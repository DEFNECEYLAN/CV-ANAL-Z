import {test,expect,type Locator,type Page} from "@playwright/test";
import {dataFor} from "./support/mobile-fixtures";

async function setup(page:Page,role:string,width:number){
 await page.setViewportSize({width,height:844});
 const data:Record<string,unknown>=dataFor(role);
 await page.route("**/api/**",route=>{const key=new URL(route.request().url()).pathname.replace("/api","");return route.fulfill(key in data?{json:data[key]}:{status:404,json:{detail:"Kontrol verisi bulunamadı."}});});
}
async function touchable(target:Locator){
 await expect(target).toBeVisible();await target.scrollIntoViewIfNeeded();
 const box=await target.boundingBox();expect(box).not.toBeNull();expect(box!.height).toBeGreaterThanOrEqual(44);expect(box!.width).toBeGreaterThanOrEqual(44);
 expect(await target.evaluate(el=>{const r=el.getBoundingClientRect();const top=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return top!==null&&(el===top||el.contains(top));})).toBe(true);
}
async function fits(page:Page){expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}

test("an application with a long unbroken job title fits small phone screens",async({page})=>{
 const data:Record<string,unknown>=dataFor("candidate");
 data["/candidate/applications/20"]={...(data["/candidate/applications/20"] as object),job_title:"Akış Doğrulama abcdef0123456789abcdef0123"};
 await page.route("**/api/**",route=>route.fulfill({json:data[new URL(route.request().url()).pathname.replace(/^\/api/,"")]??{}}));
 for(const width of [320,390]){
  await page.setViewportSize({width,height:844});await page.goto("/aday/basvurular/20");
  await expect(page.locator(".candidate-page-heading h1")).toContainText("abcdef0123456789");await fits(page);
 }
});

for(const width of [320,390,768]){
 test(`candidate profile removal controls are touchable and work at ${width}px`,async({page})=>{
  await setup(page,"candidate",width);await page.goto("/aday/profil");
  for(const name of ["Projeyi kaldır","Sertifikayı kaldır","Dili kaldır"])await touchable(page.getByRole("button",{name,exact:true}));
  await touchable(page.getByRole("checkbox",{name:/Profilimi başvurularım üzerinden/}).locator(".."));
  await page.getByRole("button",{name:"Projeyi kaldır",exact:true}).click();await expect(page.getByRole("button",{name:"Projeyi kaldır",exact:true})).toHaveCount(0);await fits(page);
 });
 test(`candidate file input and summary refresh remain usable at ${width}px`,async({page})=>{
  await setup(page,"candidate",width);await page.goto("/aday/cvler");const file=page.getByLabel("CV dosyası",{exact:true});await touchable(file);await fits(page);
  await page.goto("/aday/ozet");await touchable(page.getByRole("button",{name:"Özeti yenile",exact:true}));await page.getByRole("button",{name:"Özeti yenile",exact:true}).click();await expect(page.getByRole("button",{name:"Özeti yenile",exact:true})).toBeEnabled();await fits(page);
 });
 test(`recruiter form return action remains touchable at ${width}px`,async({page})=>{
  await setup(page,"recruiter",width);await page.goto("/ik");const selection=page.getByRole("checkbox").first();await touchable(selection.locator(".."));await selection.locator("..").click();await expect(selection).toBeChecked();
  await page.goto("/ik/ilanlar/yeni");const back=page.getByRole("button",{name:/İlanlara dön/});await touchable(back);await touchable(page.getByRole("button",{name:"Vazgeç",exact:true}));await fits(page);
  await back.click();await expect(page).toHaveURL(/\/ik\/ilanlar$/);
 });

}
