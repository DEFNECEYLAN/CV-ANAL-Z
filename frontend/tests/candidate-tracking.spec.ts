import {acceptedPrivacyState} from "./support/privacy";
import {analyzeAndApply} from "./support/flow";
import {execFileSync} from "node:child_process";
import {backendPython} from "./support/python";
import {randomUUID} from "node:crypto";
import {test,expect} from "@playwright/test";

test("candidate tracks only their own application, analysis and assigned exam",async({page,browser})=>{
 test.setTimeout(60000);
 const marker=String(Date.now());const title=`Başvuru Takibi ${marker}`;
 const setup=`
import sys,json
sys.path.insert(0,'../backend')
from app.database import Base,engine,SessionLocal
from app.models import User,Job,Application
from app.security import hash_password
Base.metadata.create_all(engine)
with SessionLocal() as db:
    if not db.query(User).filter(User.email=='tracking-hr@example.com').first():
        db.add(User(name='TRACKING_PRIVATE_HR',email='tracking-hr@example.com',role='recruiter',password_hash=hash_password('Tracking-HR-Password!7')))
    other=User(name='Other Candidate '+sys.argv[1],email='other-'+sys.argv[1]+'@example.com',role='candidate',password_hash=hash_password('Other-Candidate-Password!7'))
    job=Job(title='Başvuru Takibi '+sys.argv[1],department='Mühendislik',level='Junior',location='İstanbul',description='Python ve SQL kullanarak backend servisleri ve iş süreçleri geliştirin.',skills_json='["Python","SQL"]',status='published')
    db.add_all([other,job]);db.flush()
    app=Application(job_id=job.id,candidate_user_id=other.id,full_name=other.name,email=other.email,cv_filename='cv.txt',cv_text='PRIVATE_OTHER_CV_CONTENT',score=61)
    db.add(app);db.commit();print(json.dumps({'job':job.id,'other':app.id}))
`;
 const fixture=JSON.parse(execFileSync(backendPython,["-c",setup,marker],{env:{...process.env,DATABASE_URL:"sqlite:///../work/browser-verification.db"},encoding:"utf8"}));
 const errors:string[]=[];page.on("pageerror",e=>errors.push(e.message));
 await page.goto("/giris");await page.getByRole("button",{name:"Aday hesabı oluşturun",exact:true}).click();await page.getByLabel("Ad soyad").fill("Başvuru Takip Adayı");await page.getByLabel("E-posta adresi").fill(`tracking-${marker}@example.com`);await page.getByLabel("Şifre",{exact:true}).fill("Tracking-Candidate-Password!7");await page.getByRole("button",{name:"Aday hesabı oluştur",exact:true}).click();await expect(page).toHaveURL(/\/aday\/ozet$/);await page.getByRole("link",{name:"Pozisyonlar",exact:true}).click();
 await page.getByRole("link",{name:"Başvurularım",exact:true}).click();await expect(page.getByRole("heading",{name:"Henüz bir başvurunuz yok.",exact:true})).toBeVisible();
 await page.getByRole("link",{name:"Pozisyonlar",exact:true}).click();await page.getByRole("button",{name:new RegExp(title)}).click();await page.getByLabel("Özgeçmiş (PDF, DOCX, TXT)").setInputFiles({name:"ozgecmis.txt",mimeType:"text/plain",buffer:Buffer.from("Python ve SQL ile iş süreçlerini destekleyen backend uygulamaları geliştirdim.")});
 const applied=page.waitForResponse(r=>r.url().endsWith("/api/applications")&&r.request().method()==="POST");await analyzeAndApply(page);const application=await (await applied).json();
 await page.getByRole("link",{name:/Kaydedilen başvuruyu takip et/}).click();await expect(page.getByRole("heading",{name:title,exact:true})).toBeVisible();await expect(page.getByRole("heading",{name:"Başvuru alındı",exact:true})).toBeVisible();await expect(page.getByRole("heading",{name:"Puanın arkasında ne var?",exact:true})).toBeVisible();
 await page.reload();await expect(page.getByRole("region",{name:"Değerlendirmeye esas ilan koşulları"})).toBeVisible();
 const hr=await browser.newContext({storageState:acceptedPrivacyState});const headers={"X-CVDoJo-Request":"1"};
 expect((await hr.request.post("/api/auth/login",{headers,data:{email:"tracking-hr@example.com",password:"Tracking-HR-Password!7"}})).ok()).toBe(true);
 const examResponse=await hr.request.post(`/api/applications/${application.id}/exam`,{headers});expect(examResponse.ok()).toBe(true);const exam=await examResponse.json();
 expect((await hr.request.post(`/api/applications/${application.id}/reviews`,{headers,data:{request_id:randomUUID(),note:"PRIVATE_HR_INTERVIEW_DO_NOT_EXPOSE",decision:"advance",rationale:"PRIVATE_HR_DECISION_DO_NOT_EXPOSE"}})).ok()).toBe(true);
 expect((await hr.request.patch(`/api/applications/${application.id}/stage`,{headers,data:{stage:"mulakat",expected_stage:"sinav",reason:"PRIVATE_STAGE_REASON_DO_NOT_EXPOSE",request_id:randomUUID()}})).ok()).toBe(true);
 await page.reload();await expect(page.getByRole("heading",{name:"Görüşme",exact:true})).toBeVisible();
 expect(await page.locator("body").textContent()).not.toContain("PRIVATE_");
 const safe=await (await page.request.get(`/api/candidate/applications/${application.id}`)).json();expect(JSON.stringify(safe)).not.toContain("PRIVATE_");expect(safe.composite_score).toBeUndefined();
 await page.getByRole("link",{name:/Atanan sınava git/}).click();await expect(page).toHaveURL(new RegExp(`/sinav/${exam.id}$`));await expect(page.getByRole("button",{name:"Sınava başla",exact:true})).toBeVisible();
 await page.goto("/aday/basvurular");await expect(page.locator(".candidate-application-list>article")).toHaveCount(1);await page.getByRole("combobox",{name:"Başvuru durumu",exact:true}).selectOption("basvuru");await expect(page.getByRole("heading",{name:"Bu aşamada başvurunuz bulunmuyor.",exact:true})).toBeVisible();await page.getByRole("combobox",{name:"Başvuru durumu",exact:true}).selectOption("mulakat");await expect(page.locator(".candidate-application-list>article")).toHaveCount(1);
 const jobs=await (await hr.request.get("/api/recruiter/jobs")).json();const job=jobs.find((item:{id:number})=>item.id===fixture.job);const body={title:job.title,department:job.department,level:job.level,location:job.location,description:"Docker uygulamaları ve dağıtım süreçleri için güncellenmiş pozisyon.",skills:["Docker"],status:"closed",expected_version:job.version,reason:"Başvuru dönemi tamamlandı ve yeni gereksinimler kayda alındı.",request_id:randomUUID()};
 expect((await hr.request.patch(`/api/jobs/${job.id}`,{headers,data:body})).ok()).toBe(true);
 await page.getByRole("button",{name:"Durumları yenile",exact:true}).click();await expect(page.getByText("İlan yeni başvuruya kapalı.",{exact:false})).toBeVisible();
 await page.setViewportSize({width:1440,height:1000});await page.screenshot({path:"../work/candidate-tracking-desktop.png",fullPage:true});await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:"../work/candidate-tracking-mobile.png",fullPage:true});
 await page.getByRole("link",{name:/Başvuru ve analiz ayrıntıları/}).click();const basis=page.getByRole("region",{name:"Değerlendirmeye esas ilan koşulları"});await basis.getByText("İlan metnini ve gereksinimleri göster",{exact:true}).click();await expect(basis.getByText("Yetkinlikler: Python, SQL",{exact:true})).toBeVisible();
 expect((await page.request.get(`/api/candidate/applications/${fixture.other}`)).status()).toBe(404);await page.goto(`/aday/basvurular/${fixture.other}`);await expect(page.getByRole("alert").filter({hasText:"Başvuru bulunamadı"})).toBeVisible();expect(await page.locator("body").textContent()).not.toContain("PRIVATE_OTHER_CV_CONTENT");
 await hr.close();expect(errors).toEqual([]);
});
