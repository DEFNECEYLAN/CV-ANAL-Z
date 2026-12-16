import {test,expect,type Page} from "@playwright/test";

const application={id:20,job_id:10,job_title:"Backend Geliştirici",stage:"basvuru",created_at:"2026-12-01T10:00:00Z",score:78,job_status:"published",exam_id:null,exam_status:null,exam_score:null};
async function setup(page:Page){
 await page.route("**/api/**",route=>{
  const path=new URL(route.request().url()).pathname.replace("/api","");
  return route.fulfill({json:path==="/auth/me"?{role:"candidate",name:"Başvuru Kontrolü",email:"applications@example.com"}:path==="/notifications/unread-count"?{unread_count:0}:{}});
 });
}
test("filtered empty state clears the filter and cards explain the current stage",async({page})=>{
 await setup(page);
 await page.route("**/api/candidate/applications?*",route=>route.fulfill({json:{items:new URL(route.request().url()).searchParams.has("stage")?[]:[application],next_cursor:null}}));
 await page.goto("/aday/basvurular");
 await expect(page.getByText("Başvurunuz kaydedildi.",{exact:false})).toBeVisible();
 for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
 await page.getByRole("combobox",{name:"Başvuru durumu",exact:true}).selectOption("mulakat");
 await expect(page.getByRole("heading",{name:"Bu aşamada başvurunuz bulunmuyor.",exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Tüm başvuruları göster",exact:true}).click();
 await expect(page.locator(".candidate-application-list>article")).toHaveCount(1);
 await expect(page.getByRole("combobox",{name:"Başvuru durumu",exact:true})).toHaveValue("");
 await page.setViewportSize({width:1440,height:1000});await page.screenshot({path:"../work/applications-after-desktop.png",fullPage:true});
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:"../work/applications-after-mobile.png",fullPage:true});
});
test("refresh failure preserves the list and retry starts at the first page",async({page})=>{
 await setup(page);let first=0,older=0;
 await page.route("**/api/candidate/applications?*",route=>{
  if(new URL(route.request().url()).searchParams.has("before_id")){older++;return route.fulfill({json:{items:[],next_cursor:null}});}
  first++;return route.fulfill(first===2?{status:503,json:{detail:"Durumlar alınamadı."}}:{json:{items:[application],next_cursor:20}});
 });
 await page.goto("/aday/basvurular");
 await expect(page.locator(".candidate-application-list>article")).toHaveCount(1);
 await page.getByRole("button",{name:"Durumları yenile",exact:true}).click();
 await expect(page.getByText("Durumlar alınamadı.",{exact:true})).toBeVisible();
 await expect(page.locator(".candidate-application-list>article")).toHaveCount(1);
 await page.getByRole("button",{name:"Yeniden dene",exact:true}).click();
 await expect(page.getByText("Durumlar alınamadı.",{exact:true})).toHaveCount(0);
 await expect(page.getByRole("button",{name:"Durumları yenile",exact:true})).toBeEnabled();
 expect(first).toBe(3);expect(older).toBe(0);
});
test("a delayed pagination error cannot leak into another filter",async({page})=>{
 await setup(page);let release!:()=>void;const gate=new Promise<void>(resolve=>{release=resolve;});
 await page.route("**/api/candidate/applications?*",async route=>{
  const params=new URL(route.request().url()).searchParams;
  if(params.has("before_id")){await gate;return route.fulfill({status:503,json:{detail:"Eski listenin sayfası yüklenemedi."}});}
  return route.fulfill({json:{items:params.has("stage")?[]:[application],next_cursor:params.has("stage")?null:20}});
 });
 await page.goto("/aday/basvurular");
 await page.getByRole("button",{name:"Önceki başvuruları göster",exact:true}).click();
 await page.getByRole("combobox",{name:"Başvuru durumu",exact:true}).selectOption("mulakat");
 await expect(page.getByRole("heading",{name:"Bu aşamada başvurunuz bulunmuyor.",exact:true})).toBeVisible();
 const response=page.waitForResponse(r=>r.url().includes("before_id=20"));release();await response;
 await expect(page.getByText("Eski listenin sayfası yüklenemedi.",{exact:true})).toHaveCount(0);
});
