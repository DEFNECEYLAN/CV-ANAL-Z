import {test, expect, type Page} from "@playwright/test";
import {privateAnalysis} from "./support/flow";

const job={...privateAnalysis().job_basis,status:"published"};
const document={id:7,title:"Güncel CV",filename:"cv.txt",byte_size:80,created_at:"2026-12-01T10:00:00Z"};
async function setup(page:Page){
  await page.route("**/api/**",route=>{
    const path=new URL(route.request().url()).pathname.replace("/api","");
    const data:Record<string,unknown>={
      "/auth/me":{role:"candidate",name:"Akış Kontrolü",email:"flow@example.com",token:""},
      "/jobs":[job],"/notifications/unread-count":{unread_count:0},"/exams":[],
      "/candidate/saved-jobs/ids":{job_ids:[],max_items:100},
      "/candidate/cvs":{items:[document],max_file_bytes:1024},
    };
    return route.fulfill({json:data[path]??{}});
  });
}

test("invalid CV files explain the problem before any upload",async({page})=>{
  await setup(page);let uploads=0;
  await page.route("**/api/candidate/cvs",route=>{
    if(route.request().method()==="POST")uploads++;
    return route.fulfill({json:{items:[],max_file_bytes:1024}});
  });
  await page.goto("/aday?job=10");
  const file=page.getByLabel("Özgeçmiş (PDF, DOCX, TXT)",{exact:true});
  for(const [name,buffer,message] of [
    ["cv.exe",Buffer.from("invalid"),"PDF, DOCX veya TXT biçiminde"],
    ["cv.txt",Buffer.alloc(0),"Seçtiğiniz dosya boş"],
    ["cv.txt",Buffer.alloc(1025),"sınırını aşıyor"],
  ] as const){
    await file.setInputFiles({name,mimeType:"application/octet-stream",buffer});
    await expect(page.locator(".positions-flow-error")).toContainText(message);
    await expect(page.locator(".positions-flow-error")).toBeFocused();
  }
  expect(uploads).toBe(0);
});

test("CV library recovers in place and analysis never submits an application",async({page})=>{
  await setup(page);let loads=0,applications=0;
  await page.route("**/api/candidate/cvs",route=>++loads===1?route.fulfill({status:503,json:{detail:"CV listesi alınamadı."}}):route.fulfill({json:{items:[document]}}));
  await page.route("**/api/candidate/cvs/7/analyze",route=>route.fulfill({json:privateAnalysis()}));
  await page.route("**/api/applications",route=>{applications++;return route.fulfill({json:{id:99}});});
  await page.goto("/aday?job=10");
  await page.getByLabel("Özgeçmiş kaynağı",{exact:true}).selectOption("library");
  await expect(page.getByText("CV listesi alınamadı.",{exact:true})).toBeVisible();
  await expect(page.getByRole("button",{name:"Analiz sonucunu gör",exact:true})).toBeDisabled();
  await page.getByRole("button",{name:"CV listesini yeniden yükle",exact:true}).click();
  await page.getByLabel("Kayıtlı CV",{exact:true}).selectOption("7");
  await page.getByRole("button",{name:"Analiz sonucunu gör",exact:true}).click();
  await expect(page.getByRole("heading",{level:1})).toBeFocused();
  await expect(page.getByText("CV uyum puanı: 85 / 100",{exact:true})).toBeVisible();
  await expect(page.getByRole("heading",{name:"CV’de kanıt bulunamayan yetkinlikler",exact:true})).toBeVisible();
  await expect(page.getByRole("region",{name:"Başvurmadan analiz sonucu"})).toContainText("Henüz başvuru gönderilmedi.");
  expect(applications).toBe(0);
});

test("analysis locks its inputs and a failed analysis retries the uploaded CV",async({page})=>{
  await setup(page);let uploads=0,analyses=0;
  let release!:()=>void;const gate=new Promise<void>(resolve=>{release=resolve;});
  await page.route("**/api/candidate/cvs",route=>{
    if(route.request().method()==="GET")return route.fulfill({json:{items:[]}});
    uploads++;return route.fulfill({status:201,json:{document}});
  });
  await page.route("**/api/candidate/cvs/7/analyze",async route=>{
    analyses++;
    if(analyses===1){await gate;return route.fulfill({status:503,json:{detail:"Analiz şu anda tamamlanamadı."}});}
    return route.fulfill({json:privateAnalysis()});
  });
  await page.goto("/aday?job=10");
  await page.getByLabel("Özgeçmiş (PDF, DOCX, TXT)",{exact:true}).setInputFiles({name:"cv.txt",mimeType:"text/plain",buffer:Buffer.from("Python SQL")});
  await page.getByRole("button",{name:"Analiz sonucunu gör",exact:true}).click();
  await expect(page.getByLabel("Özgeçmiş kaynağı",{exact:true})).toBeDisabled();
  await expect(page.getByRole("button",{name:"← Pozisyonlara dön",exact:true})).toBeDisabled();
  await page.locator(".positions-application-form").evaluate(form=>form.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true})));
  release();
  await expect(page.locator(".positions-flow-error")).toHaveText("Analiz şu anda tamamlanamadı.");
  await expect(page.getByLabel("Kayıtlı CV",{exact:true})).toHaveValue("7");
  await page.getByRole("button",{name:"Analiz sonucunu gör",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Analiziniz hazır",exact:true})).toBeVisible();
  expect(uploads).toBe(1);expect(analyses).toBe(2);
});
