import {analyzeAndApply,privateAnalysis} from "./support/flow";
import {test,expect,type Page} from "@playwright/test";

const jobs=[
  {id:101,title:"Backend Geliştirici",department:"Mühendislik",level:"Mid",location:"İstanbul / Hibrit",description:"Python ve SQL ile kurumsal servisler geliştirin.",skills:["Python","SQL","FastAPI","Docker","Git","Pytest"],status:"published",version:4,created_at:"2026-11-01",updated_at:"2026-11-01"},
  {id:102,title:"Veri Analisti",department:"Veri",level:"Junior",location:"Ankara",description:"Veri analizi ve raporlama.",skills:["Python","SQL"],status:"published",version:1,created_at:"2026-11-01",updated_at:"2026-11-01"},
  {id:103,title:"Arayüz Geliştirici",department:"Mühendislik",level:"Junior",location:"Uzaktan",description:"Web arayüzleri geliştirin.",skills:["React","TypeScript"],status:"published",version:1,created_at:"2026-11-01",updated_at:"2026-11-01"},
];

async function fixture(page:Page){
  await page.route("**/api/**",async route=>{
    const path=new URL(route.request().url()).pathname.replace("/api","");
    const data:Record<string,unknown>={
      "/auth/me":{role:"candidate",name:"Görünüm Kontrolü",email:"positions-check@example.com",token:""},
      "/notifications/unread-count":{unread_count:0},
      "/jobs":jobs,
      "/candidate/cvs":{items:[],total_count:0},
      "/candidate/saved-jobs/ids":{job_ids:[],total_count:0,max_items:100},
      "/exams":[
        {id:11,job_title:"Backend Geliştirici",status:"cancelled",score:null},
        {id:12,job_title:"Backend Geliştirici",status:"submitted",score:86},
        {id:13,job_title:"Backend Geliştirici",status:"ready",score:null},
        {id:14,job_title:"Backend Geliştirici",status:"started",score:null},
      ],
    };
    if(path in data)return route.fulfill({json:data[path]});
    return route.fulfill({status:404,json:{detail:"Beklenmeyen kontrol isteği"}});
  });
}

test("position search combines department and experience filters and clears no-results state",async({page})=>{
  await fixture(page);await page.goto("/aday");
  const cards=page.locator(".positions-job-list article");await expect(cards).toHaveCount(3);
  await page.getByLabel("Pozisyon veya yetkinlik",{exact:true}).fill("PYTHON");await expect(cards).toHaveCount(2);
  await page.getByLabel("Departman",{exact:true}).selectOption("Veri");await expect(cards).toHaveCount(1);await expect(cards.first()).toContainText("Veri Analisti");
  await page.getByLabel("Deneyim seviyesi",{exact:true}).selectOption("Mid");await expect(cards).toHaveCount(0);await expect(page.getByRole("heading",{name:"Aramanızla eşleşen ilan bulunamadı."})).toBeVisible();
  await page.getByRole("button",{name:"Tüm ilanları göster",exact:true}).click();await expect(cards).toHaveCount(3);
  await page.getByLabel("Pozisyon veya yetkinlik",{exact:true}).fill("İSTANBUL");await expect(cards).toHaveCount(1);
});

test("three-step analysis keeps the CV private until an explicit application is sent",async({page})=>{
  await fixture(page);
  let submissions=0;
  await page.route("**/api/candidate/cvs",route=>route.request().method()==="GET"?route.fulfill({json:{items:[],used_bytes:0,max_files:20,max_bytes:50000000}}):route.fulfill({status:201,json:{document:{id:7,title:"Özgeçmiş",filename:"cv.txt",byte_size:80,created_at:"2026-12-01"}}}));
  const analysis={...privateAnalysis(),job_id:101,job_basis:{...privateAnalysis().job_basis,...jobs[0]}};
  await page.route("**/api/candidate/cvs/7/analyze",route=>route.fulfill({json:analysis}));
  await page.route("**/api/applications",route=>{submissions++;return route.fulfill({json:{id:71}});});
  await page.goto("/aday");
  await expect(page.getByRole("navigation",{name:"Aday çalışma alanı",exact:true}).getByRole("link")).toHaveCount(3);
  await page.setViewportSize({width:1440,height:1000});await page.screenshot({path:"../work/flow-step-1.png",fullPage:true});
  await page.getByRole("button",{name:/Backend Geliştirici/}).click();
  await expect(page.locator('.workflow-steps [aria-current="step"]')).toContainText("CV’ni seç");
  await expect(page.locator(".positions-job-list article")).toHaveCount(0);
  await page.getByLabel("Özgeçmiş (PDF, DOCX, TXT)",{exact:true}).setInputFiles({name:"cv.txt",mimeType:"text/plain",buffer:Buffer.from("Python ve SQL ile kurumsal uygulama geliştirme deneyimi.")});
  await page.screenshot({path:"../work/flow-step-2.png",fullPage:true});
  await page.getByRole("button",{name:"Analiz sonucunu gör",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Analiziniz hazır",exact:true})).toBeVisible();
  expect(submissions).toBe(0);
  await expect(page.getByText("Henüz başvuru gönderilmedi.",{exact:false})).toBeVisible();
  await page.screenshot({path:"../work/flow-step-3.png",fullPage:true});
  for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
  await page.getByRole("button",{name:"Başvuruyu gönder",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Başvurunuz kaydedildi.",exact:true})).toBeVisible();
  expect(submissions).toBe(1);
  await expect(page.getByRole("button",{name:"Başvuruyu gönder",exact:true})).toHaveCount(0);
  await page.route("**/api/jobs/101/exam",route=>route.fulfill({status:503,json:{detail:"Değerlendirme şu anda başlatılamıyor."}}));
  await page.locator("summary").filter({hasText:/^Hazırlık seçenekleri$/}).click();
  await page.getByRole("button",{name:"Mesleki değerlendirmeye geç",exact:true}).click();
  await expect(page.getByRole("alert").filter({hasText:"Değerlendirme şu anda başlatılamıyor."})).toBeVisible();
  await expect(page.getByRole("heading",{name:"Başvurunuz kaydedildi.",exact:true})).toBeVisible();
});

test("exam records remain distinct, prioritize active work and expose all statuses",async({page})=>{
  await fixture(page);await page.goto("/aday");await page.locator("summary").filter({hasText:/^Mesleki değerlendirmelerim$/}).click();const exams=page.getByRole("region",{name:"Mesleki değerlendirmelerim",exact:true});
  await expect(exams.locator("li")).toHaveCount(3);await expect(exams.locator("li").first()).toContainText("#14");
  await expect(exams.getByRole("link",{name:/Devam et/})).toHaveAttribute("href","/sinav/14");
  await expect(exams.getByRole("link",{name:/Sınava git/})).toHaveAttribute("href","/sinav/13");
  await expect(exams.getByText("Puan: 86 / 100",{exact:true})).toBeVisible();
  await exams.getByRole("button",{name:"Tüm değerlendirmeleri göster (4)",exact:true}).click();await expect(exams.locator("li")).toHaveCount(4);
  await expect(exams.getByRole("link",{name:/Kaydı gör/})).toHaveAttribute("href","/sinav/11");await expect(exams.getByText("İptal edildi",{exact:true})).toBeVisible();
});

test("job selection preserves application version and upload, refresh errors retain current job",async({page})=>{
  await fixture(page);const errors:string[]=[];page.on("pageerror",error=>errors.push(error.message));await page.goto("/aday?job=101");
  const form=page.locator(".positions-application-form");await expect(form.getByRole("heading",{name:"Backend Geliştirici",exact:true})).toBeVisible();
  await form.getByLabel("Özgeçmiş (PDF, DOCX, TXT)",{exact:true}).setInputFiles({name:"ozgecmis.txt",mimeType:"text/plain",buffer:Buffer.from("Python ve SQL ile servis geliştirme deneyimi.")});
  let submitted=false;
  await page.route("**/api/candidate/cvs",async route=>{expect(route.request().postDataBuffer()?.toString()).toContain('filename="ozgecmis.txt"');await route.fulfill({status:201,json:{document:{id:7,title:"Özgeçmiş",filename:"ozgecmis.txt",byte_size:80,created_at:"2026-12-01"}}});});
  await page.route("**/api/candidate/cvs/7/analyze",async route=>{expect(route.request().postDataJSON()).toEqual({job_id:101,job_version:4});submitted=true;await route.fulfill({status:409,json:{detail:"İlan koşulları güncellendi. İlanı yeniden inceleyin."}});});
  await analyzeAndApply(page);await expect(form.getByText("İlan koşulları güncellendi. İlanı yeniden inceleyin.",{exact:true})).toBeVisible();expect(submitted).toBe(true);
  await page.route("**/api/jobs",route=>route.fulfill({status:503,json:{detail:"İlan listesi şu anda alınamıyor."}}));
  await page.getByText("İlan koşullarını incele",{exact:true}).click();await page.getByRole("button",{name:"İlan listesini yenile",exact:true}).click();await expect(page.getByRole("alert").filter({hasText:"İlan listesi şu anda alınamıyor."})).toBeVisible();await expect(form).toBeVisible();await page.getByRole("button",{name:"← Pozisyonlara dön",exact:true}).click();await expect(page.locator(".positions-job-list article")).toHaveCount(3);
  await page.route("**/api/jobs",route=>route.fulfill({json:[]}));await page.getByRole("button",{name:"İlan listesini yenile",exact:true}).click();await expect(page.getByRole("heading",{name:"Şu anda açık pozisyon bulunmuyor.",exact:true})).toBeVisible();await expect(form).toHaveCount(0);
  for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
  expect(errors).toEqual([]);
});
