import {acceptedPrivacyState} from "./support/privacy";
import {analyzeAndApply} from "./support/flow";
import {execFileSync} from "node:child_process";
import {backendPython} from "./support/python";
import {test,expect} from "@playwright/test";

test("draft publication, snapshots, editing and closure preserve prior applications",async({page,browser})=>{
 test.setTimeout(90000);
 const script=`
import sys
sys.path.insert(0,'../backend')
from app.database import Base,engine,SessionLocal
from app.models import User
from app.security import hash_password
Base.metadata.create_all(engine)
with SessionLocal() as db:
    if not db.query(User).filter(User.email=='jobs-hr@example.com').first():
        db.add(User(name='İlan Yönetimi İK',email='jobs-hr@example.com',role='recruiter',password_hash=hash_password('Jobs-HR-Password!7')))
        db.commit()
`;
 execFileSync(backendPython,["-c",script],{env:{...process.env,DATABASE_URL:"sqlite:///../work/browser-verification.db"}});
 const title=`Kurumsal Backend ${Date.now()}`;
 const errors:string[]=[];page.on("pageerror",e=>errors.push(e.message));
 await page.goto("/giris");await page.getByLabel("E-posta adresi").fill("jobs-hr@example.com");await page.getByLabel("Şifre",{exact:true}).fill("Jobs-HR-Password!7");await page.getByRole("button",{name:"Giriş yap",exact:true}).click();
 await expect(page.getByRole("heading",{name:"Aday panosu",exact:true})).toBeVisible();await page.getByRole("link",{name:"İlanlar",exact:true}).click();
 await expect(page.getByRole("form",{name:"İlan düzenleme formu"})).toHaveCount(0);await page.getByRole("link",{name:"Yeni ilan oluştur",exact:false}).click();await expect(page).toHaveURL(/\/ik\/ilanlar\/yeni$/);
 const editor=page.getByRole("form",{name:"İlan düzenleme formu"});
 await editor.getByLabel("Başlık",{exact:true}).fill(title);
 await editor.getByLabel("Çalışma biçimi",{exact:true}).selectOption("hybrid");await editor.getByLabel("İstihdam türü",{exact:true}).selectOption("full_time");await editor.getByLabel("Tercih edilen yetkinlikler (virgülle)",{exact:true}).fill("Docker");
 const draftResponse=page.waitForResponse(r=>r.url().endsWith("/api/jobs")&&r.request().method()==="POST");
 await editor.getByRole("button",{name:"Taslağı kaydet",exact:true}).click();
 const draft=await (await draftResponse).json();expect(draft.status).toBe("draft");expect(draft.work_mode).toBe("hybrid");expect(draft.employment_type).toBe("full_time");expect(draft.preferred_skills).toEqual(["Docker"]);
 await expect(page).toHaveURL(new RegExp(`/ik/ilanlar/${draft.id}/duzenle$`));await expect(editor.getByLabel("Başlık",{exact:true})).toHaveValue(title);await page.getByRole("button",{name:"Kaydedilen ilanı önizle",exact:true}).click();await expect(page.getByRole("region",{name:"Kaydedilen ilan önizlemesi"}).getByRole("heading",{name:title,exact:true})).toBeVisible();await page.getByRole("button",{name:"Düzenle",exact:true}).click();
 expect((await (await page.request.get("/api/jobs")).json()).some((j:{id:number})=>j.id===draft.id)).toBe(false);
 await editor.getByLabel("İlan durumu",{exact:true}).selectOption("published");
 await editor.getByLabel("Değişiklik gerekçesi",{exact:true}).fill("İlanın pozisyon gereksinimleri kontrol edilerek yayıma açılıyor.");
 await editor.getByRole("button",{name:"Değişiklikleri kaydet",exact:true}).click();
 await expect(editor.getByRole("alert")).toContainText("en az 20 karakterlik açıklama");
 await editor.getByLabel("İlan metni",{exact:true}).fill("Python ve SQL ile kurum içi uygulamalar ve backend servisleri geliştirin.");
 await editor.getByLabel("Yetkinlikler (virgülle)",{exact:true}).fill("Python, SQL");
 await editor.getByRole("button",{name:"Değişiklikleri kaydet",exact:true}).click();
 await expect(editor.getByRole("status")).toContainText("İlan güncellendi");
 const context=await browser.newContext({storageState:acceptedPrivacyState});const candidate=await context.newPage();
 await candidate.goto("/giris");await candidate.getByRole("button",{name:"Aday hesabı oluşturun",exact:true}).click();await candidate.getByLabel("Ad soyad").fill("İlan Başvuru Adayı");await candidate.getByLabel("E-posta adresi").fill(`job-candidate-${Date.now()}@example.com`);await candidate.getByLabel("Şifre",{exact:true}).fill("Jobs-Candidate-Password!7");await candidate.getByRole("button",{name:"Aday hesabı oluştur",exact:true}).click();await expect(candidate).toHaveURL(/\/aday\/ozet$/);await candidate.getByRole("link",{name:"Pozisyonlar",exact:true}).click();
 await expect(candidate).toHaveURL(/\/aday$/);await candidate.goto("/aday");await candidate.getByRole("button",{name:new RegExp(title)}).click();
 const cv={name:"ozgecmis.txt",mimeType:"text/plain",buffer:Buffer.from("Python ve SQL ile backend servisleri ve kurum içi uygulamalar geliştirdim.")};
 await candidate.getByLabel("Özgeçmiş (PDF, DOCX, TXT)").setInputFiles(cv);
 const appliedResponse=candidate.waitForResponse(r=>r.url().endsWith("/api/applications")&&r.request().method()==="POST");await analyzeAndApply(candidate);const application=await (await appliedResponse).json();expect(application.job_basis.source).toBe("submission");expect(application.job_basis.version).toBe(2);
 await candidate.getByRole("button",{name:"← CV seçimine dön",exact:true}).click();
 await editor.getByLabel("Yetkinlikler (virgülle)",{exact:true}).fill("Docker");await editor.getByLabel("İlan metni",{exact:true}).fill("Docker kullanarak konteyner uygulamaları ve dağıtım süreçleri yönetin.");await editor.getByLabel("Değişiklik gerekçesi",{exact:true}).fill("Yeni ekip gereksinimleri nedeniyle Docker yetkinliği aranmaya başlandı.");await editor.getByRole("button",{name:"Değişiklikleri kaydet",exact:true}).click();await expect(editor.getByRole("status")).toContainText("İlan güncellendi");
 const preserved=await (await page.request.get(`/api/applications/${application.id}`)).json();expect(preserved.job_basis).toEqual(application.job_basis);expect(preserved.score).toBe(application.score);expect(preserved.explanation).toEqual(application.explanation);
 await candidate.getByLabel("Özgeçmiş kaynağı",{exact:true}).selectOption("upload");await candidate.getByLabel("Özgeçmiş (PDF, DOCX, TXT)").setInputFiles(cv);await analyzeAndApply(candidate);await expect(candidate.getByText("İlan koşulları güncellendi.",{exact:false})).toBeVisible();
 await editor.getByLabel("İlan durumu",{exact:true}).selectOption("closed");await editor.getByLabel("Değişiklik gerekçesi",{exact:true}).fill("Başvuru dönemi tamamlandığı için yeni başvurular kapatıldı.");await editor.getByRole("button",{name:"Değişiklikleri kaydet",exact:true}).click();await expect(editor.getByRole("status")).toContainText("İlan güncellendi");
 await analyzeAndApply(candidate);await expect(candidate.getByText("Bu ilan yeni başvuruya açık değil.",{exact:false})).toBeVisible();
 expect((await (await candidate.request.get("/api/jobs")).json()).some((j:{id:number})=>j.id===draft.id)).toBe(false);
 await page.setViewportSize({width:1440,height:1000});await page.screenshot({path:"../work/job-compose-desktop.png",fullPage:true});for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);if(width===390)await page.screenshot({path:"../work/job-compose-mobile.png",fullPage:true});}await page.getByRole("button",{name:"İlanlara dön",exact:false}).click();await expect(page).toHaveURL(/\/ik\/ilanlar$/);
 const card=page.locator(".job-record").filter({has:page.getByRole("heading",{name:title,exact:true})});await card.getByRole("button",{name:`${title} değişiklik geçmişi`,exact:true}).click();
 const history=card.getByRole("region",{name:"İlan değişiklik geçmişi"});await expect(history.getByText("Sürüm 4",{exact:true})).toBeVisible();await expect(history.getByText("Sürüm 1",{exact:true})).toBeVisible();await history.getByText("Değişen alanları göster",{exact:true}).first().click();await expect(history.getByText("Sonra: Kapalı",{exact:true})).toBeVisible();
 await page.setViewportSize({width:1440,height:1000});await card.screenshot({path:"../work/job-lifecycle-history.png"});await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await card.screenshot({path:"../work/job-lifecycle-mobile.png"});
 await page.goto(`/ik/aday/${application.id}`);const basis=page.getByRole("region",{name:"Değerlendirmeye esas ilan koşulları"});await basis.getByText("İlan metnini ve gereksinimleri göster",{exact:true}).click();await expect(basis.getByText("Yetkinlikler: Python, SQL",{exact:true})).toBeVisible();
 await context.close();expect(errors).toEqual([]);
});
