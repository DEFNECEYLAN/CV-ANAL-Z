import {analyzeAndApply,privateAnalysis} from "./support/flow";
import {test,expect,type Page} from "@playwright/test";
import {readFile} from "node:fs/promises";

async function auth(page:Page,role="candidate"){
  await page.route("**/api/auth/me",route=>route.fulfill({json:{role,name:"İş Akışı Adayı",email:"business-check@example.com",token:""}}));
  await page.route("**/api/notifications/unread-count",route=>route.fulfill({json:{unread_count:0,latest_id:0}}));
}

test("saved draft restores CV and cover letter and retries submission without another application",async({page})=>{
  await auth(page);const job={id:10,title:"Backend Geliştirici",department:"Mühendislik",level:"Mid",location:"İstanbul",description:"Python ve SQL ile kurumsal servisler geliştirin.",skills:["Python","SQL"],preferred_skills:["Docker"],work_mode:"hybrid",employment_type:"full_time",application_deadline:"2099-12-31",status:"published",version:2,created_at:"2026-12-01T10:00:00Z"};
  await page.route("**/api/jobs",route=>route.fulfill({json:[job]}));await page.route("**/api/candidate/cvs",route=>route.fulfill({json:{items:[{id:7,title:"Başvuru CV",filename:"cv.txt",byte_size:100,created_at:"2026-12-01"}],used_bytes:100,max_bytes:100000,max_files:20}}));await page.route("**/api/candidate/saved-jobs/ids",route=>route.fulfill({json:{job_ids:[],total_count:0,max_items:100}}));await page.route("**/api/exams?**",route=>route.fulfill({json:[]}));
  await page.route("**/api/candidate/cvs/7/analyze",route=>route.fulfill({json:privateAnalysis()}));
  let draft:Record<string,unknown>|null=null;let writes=0,submissions=0,lost=true;
  await page.route("**/api/candidate/jobs/10/draft",route=>{const body=route.request().postDataJSON();expect(body.cv_id).toBe(7);expect(body.cover_letter).toContain("API projem");draft={...body,id:20,job_id:10,job_title:job.title,cv_title:"Başvuru CV",version:Number(draft?.version??0)+1,available:true,current_job_version:2,updated_at:"2026-12-01T10:00:00Z"};return route.fulfill({json:draft});});
  await page.route("**/api/candidate/drafts",route=>route.fulfill({json:{items:draft?[draft]:[]}}));await page.route("**/api/candidate/drafts/20",route=>route.fulfill({json:draft}));
  await page.route("**/api/candidate/drafts/20/submit",async route=>{submissions++;if(writes===0)writes++;if(lost){lost=false;return route.abort();}return route.fulfill({json:{id:77,job_id:10,job_title:job.title,score:85,skill_score:80,semantic_score:90,summary:"Analiz tamamlandı.",matched_skills:["Python"],missing_skills:[],extra_skills:[],stage:"basvuru"}});});
  await page.goto("/aday");await page.getByRole("article",{name:job.title,exact:true}).getByRole("button",{name:/Backend Geliştirici/}).click();
  const form=page.locator(".positions-application-form");await expect(form.getByText("Hibrit",{exact:true})).toBeVisible();await page.getByText("İlan koşullarını incele",{exact:true}).click();await expect(form.getByText("Docker",{exact:true})).toBeVisible();await form.getByLabel("Özgeçmiş kaynağı",{exact:true}).selectOption("library");await form.getByLabel("Kayıtlı CV",{exact:true}).selectOption("7");await page.getByText("Ön yazı ve taslak seçenekleri",{exact:true}).click();await form.getByLabel("Ön yazı (isteğe bağlı)",{exact:true}).fill("API projem ve servis deneyimimle katkıda bulunabilirim.");await form.getByRole("button",{name:"Başvuruyu taslak olarak kaydet",exact:true}).click();await expect(page.getByText("Taslak kaydedildi. Henüz başvuru gönderilmedi.",{exact:true})).toBeVisible();expect(writes).toBe(0);
  await form.getByRole("link",{name:"Taslaklarımı aç ↗",exact:true}).click();await page.getByRole("link",{name:"Taslağa devam et ↗",exact:true}).click();await expect(form.getByLabel("Ön yazı (isteğe bağlı)",{exact:true})).toHaveValue("API projem ve servis deneyimimle katkıda bulunabilirim.");await expect(form.getByLabel("Kayıtlı CV",{exact:true})).toHaveValue("7");
  await analyzeAndApply(page);await expect(page.locator(".flow-result").getByRole("alert")).toContainText("İşlem şu anda tamamlanamıyor");await analyzeAndApply(page);await expect(page.getByRole("link",{name:/Kaydedilen başvuruyu takip et/})).toHaveAttribute("href","/aday/basvurular/77");expect(writes).toBe(1);expect(submissions).toBe(2);
});

test("account settings enforce matching passwords and show unavailable email service honestly",async({page})=>{
  await auth(page);let changed=0;await page.route("**/api/account",route=>route.fulfill({json:{name:"Aday",email:"business-check@example.com",email_verified:false,email_service_ready:false}}));await page.route("**/api/account/password",route=>{changed++;const body=route.request().postDataJSON();expect(body.current_password).toBe("Old-Secure-Password!7");expect(body.new_password).toBe("New-Secure-Password!7");return route.fulfill({json:{ok:true}});});await page.route("**/api/auth/email-service",route=>route.fulfill({json:{available:false}}));
  await page.goto("/aday/ayarlar");await expect(page.getByRole("button",{name:"Doğrulama bağlantısı gönder",exact:true})).toBeDisabled();await expect(page.getByText("E-posta hizmeti henüz yapılandırılmadı.",{exact:false})).toBeVisible();const form=page.getByRole("form",{name:"Şifre değiştirme",exact:true});await form.getByLabel("Mevcut şifre",{exact:true}).fill("Old-Secure-Password!7");await form.getByLabel("Yeni şifre",{exact:true}).fill("New-Secure-Password!7");await form.getByLabel("Yeni şifre tekrar",{exact:true}).fill("Another-Password!7");await form.getByRole("button",{name:"Şifreyi değiştir ve oturumları kapat",exact:true}).click();await expect(page.getByRole("alert").filter({hasText:"Yeni şifreler eşleşmiyor."})).toBeVisible();expect(changed).toBe(0);await form.getByLabel("Yeni şifre tekrar",{exact:true}).fill("New-Secure-Password!7");await form.getByRole("button",{name:"Şifreyi değiştir ve oturumları kapat",exact:true}).click();await expect(page).toHaveURL(/\/giris$/);expect(changed).toBe(1);await page.getByRole("link",{name:"Şifremi unuttum",exact:true}).click();await expect(page.getByRole("button",{name:"Sıfırlama bağlantısı iste",exact:true})).toBeDisabled();
});

test("reports apply cohort filters, distinguish unknown durations and export safe CSV",async({page})=>{
  await auth(page,"recruiter");const requests:string[]=[];await page.route("**/api/recruiter/jobs",route=>route.fulfill({json:[{id:10,title:"Backend"}]}));await page.route("**/api/recruiter/reports?**",route=>{requests.push(route.request().url());return route.fulfill({json:{generated_at:"2026-12-01T10:00:00Z",total_applications:2,start:new URL(route.request().url()).searchParams.get("start"),end:new URL(route.request().url()).searchParams.get("end"),outcomes:{offers:1,rejected:0,withdrawn:0},stages:[{stage:"basvuru",count:1,average_current_wait_days:2,measured_wait_count:1,average_completed_days:null,completed_transitions:0}],jobs:[{job_id:10,title:"=SUM(1+1)",applications:2,active:1,interviews:0,average_cv_score:85,offers:1,rejected:0,withdrawn:0}]}});});
  await page.goto("/ik/raporlar");await expect(page.getByRole("heading",{name:"Nerede bekleme var?",exact:true})).toBeVisible();await page.getByLabel("Başvuru başlangıç tarihi",{exact:true}).fill("2026-11-01");await page.getByLabel("Başvuru bitiş tarihi",{exact:true}).fill("2026-12-01");await page.getByLabel("Pozisyon",{exact:true}).selectOption("10");await page.getByRole("button",{name:"Raporu getir",exact:true}).click();await expect(page.getByRole("button",{name:"CSV indir",exact:true})).toBeVisible();await expect.poll(()=>requests.some(url=>url.includes("start=2026-11-01")&&url.includes("end=2026-12-01")&&url.includes("job_id=10"))).toBe(true);
  const downloadEvent=page.waitForEvent("download");await page.getByRole("button",{name:"CSV indir",exact:true}).click();const download=await downloadEvent;const path=await download.path();expect(path).not.toBeNull();const contents=await readFile(path!,"utf8");expect(contents).toContain("'=SUM(1+1)");expect(contents).toContain("Başvuru dönemi");expect(contents).toContain("Ölçüm yok");expect(contents).toContain("2026-11-01");await expect(page.getByRole("link",{name:"Başvuru aşamasındaki başvuruları incele",exact:true})).toHaveAttribute("href",/stage=basvuru.*job_id=10.*start=2026-11-01.*end=2026-12-01/);await page.emulateMedia({media:"print"});await expect(page.getByRole("button",{name:"CSV indir",exact:true})).not.toBeVisible();await expect(page.getByRole("heading",{name:"İşe alımın genel görünümü",exact:true})).toBeVisible();await page.screenshot({path:"../work/reports-print.png",fullPage:true});await page.emulateMedia({media:"screen"});
  await page.setViewportSize({width:1440,height:1000});await page.screenshot({path:"../work/reports-desktop.png",fullPage:true});for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);if(width===390)await page.screenshot({path:"../work/reports-mobile.png",fullPage:true});}
});

test("report errors disable stale exports and empty selections do not invent results",async({page})=>{
  await auth(page,"recruiter");
  let failed=false;
  await page.route("**/api/recruiter/jobs",route=>route.fulfill({json:[]}));
  await page.route("**/api/recruiter/reports?**",route=>route.fulfill(failed?{status:503,json:{detail:"Rapor servisine ulaşılamıyor."}}:{json:{generated_at:"2026-12-01T10:00:00Z",total_applications:0,start:null,end:null,outcomes:{offers:0,rejected:0,withdrawn:0},stages:[],jobs:[]}}));
  await page.goto("/ik/raporlar");
  await expect(page.getByRole("heading",{name:"Bu seçimde başvuru bulunmuyor.",exact:true})).toBeVisible();
  await expect(page.getByRole("heading",{name:"Nerede bekleme var?",exact:true})).toHaveCount(0);
  failed=true;
  await page.getByRole("button",{name:"Raporu getir",exact:true}).click();
  await expect(page.locator(".recruiter-report").getByRole("alert")).toContainText("Rapor servisine ulaşılamıyor.");
  await expect(page.getByRole("button",{name:"CSV indir",exact:true})).toBeDisabled();
  await expect(page.getByRole("button",{name:/PDF \/ Yazdır/})).toBeDisabled();
  await expect(page.getByRole("heading",{name:"Bu seçimde başvuru bulunmuyor.",exact:true})).toHaveCount(0);
  failed=false;
  await page.getByRole("button",{name:"Yeniden dene",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Bu seçimde başvuru bulunmuyor.",exact:true})).toBeVisible();
});
