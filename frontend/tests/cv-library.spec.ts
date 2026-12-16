import {analyzeAndApply,candidateTool} from "./support/flow";
import {execFileSync} from "node:child_process";
import {backendPython} from "./support/python";
import {test,expect} from "@playwright/test";

test("candidate manages multiple CVs, analyzes privately and applies explicitly",async({page})=>{
 test.setTimeout(60000);const marker=String(Date.now());const jobTitle=`CV Karşılaştırma ${marker}`;
 const script=`
import sys,json
sys.path.insert(0,'../backend')
from app.database import Base,engine,SessionLocal
from app.models import Job
Base.metadata.create_all(engine)
with SessionLocal() as db:
    job=Job(title=sys.argv[1],department='Mühendislik',level='Junior',location='İstanbul',description='Python ve SQL kullanarak backend servisleri ve iş süreçleri geliştirin.',skills_json='["Python","SQL"]',status='published')
    db.add(job);db.commit();print(job.id)
`;
 const jobId=execFileSync(backendPython,["-c",script,jobTitle],{env:{...process.env,DATABASE_URL:"sqlite:///../work/browser-verification.db"},encoding:"utf8"}).trim();
 const errors:string[]=[];page.on("pageerror",e=>errors.push(e.message));await page.goto("/giris");await page.getByRole("button",{name:"Aday hesabı oluşturun",exact:true}).click();await page.getByLabel("Ad soyad").fill("CV Kütüphane Adayı");await page.getByLabel("E-posta adresi").fill(`cv-library-${marker}@example.com`);await page.getByLabel("Şifre",{exact:true}).fill("CV-Library-Candidate-Password!7");await page.getByRole("button",{name:"Aday hesabı oluştur",exact:true}).click();await expect(page).toHaveURL(/\/aday\/ozet$/);await page.getByRole("link",{name:"Pozisyonlar",exact:true}).click();
 await candidateTool(page,"CV Kütüphanem");await expect(page.getByRole("heading",{name:"İlk CV’nizi ekleyin.",exact:true})).toBeVisible();const upload=page.getByRole("form",{name:"CV kütüphanesine yükle"});
 async function add(title:string,filename:string,content:string){await upload.getByLabel("Belge adı",{exact:true}).fill(title);await upload.getByLabel("CV dosyası",{exact:true}).setInputFiles({name:filename,mimeType:"text/plain",buffer:Buffer.from(content)});const response=page.waitForResponse(r=>r.url().endsWith("/api/candidate/cvs")&&r.request().method()==="POST");await upload.getByRole("button",{name:"CV’yi kaydet",exact:true}).click();const result=await(await response).json();await expect(page.getByRole("heading",{name:title,exact:true})).toBeVisible();return result.document;}
 const firstTitle=`Backend CV ${marker}`;const updatedTitle=`Backend Güncel ${marker}`;const secondTitle=`Veri CV ${marker}`;
 const firstText="Deneyim\nPython ve SQL ile kurum içi uygulamalar ve backend servisleri geliştirdim.";
 const first=await add(firstTitle,"backend.txt",firstText);const second=await add(secondTitle,"veri.txt","Deneyim\nPython ve Docker kullanarak veri işleme ve uygulama dağıtım projeleri geliştirdim.");
 const card=(title:string)=>page.locator(".cv-document-list>article").filter({has:page.getByRole("heading",{name:title,exact:true})});await card(firstTitle).getByRole("button",{name:"Metni önizle",exact:true}).click();await expect(card(firstTitle).locator("pre")).toContainText(firstText);const download=await page.request.get(`/api/candidate/cvs/${first.id}/download`);expect((await download.body()).toString()).toBe(firstText);expect(download.headers()["content-disposition"]).toContain("attachment");
 await card(firstTitle).getByRole("button",{name:"Adlandır",exact:true}).click();const rename=page.getByRole("form",{name:"CV adlandırma"});await rename.getByLabel("Belge adı",{exact:true}).fill(updatedTitle);await rename.getByRole("button",{name:"Adı kaydet",exact:true}).click();await expect(page.getByRole("heading",{name:updatedTitle,exact:true})).toBeVisible();
 await page.setViewportSize({width:1440,height:1000});await page.screenshot({path:"../work/cv-library-desktop.png",fullPage:true});await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:"../work/cv-library-mobile.png",fullPage:true});
 await card(updatedTitle).getByRole("link",{name:/Bu CV’yi analiz et/}).click();const selector=page.getByRole("form",{name:"Başvurmadan CV analizi"});await expect(selector.getByRole("combobox",{name:"Analiz edilecek CV",exact:true})).toHaveValue(String(first.id));await selector.getByRole("combobox",{name:"Hedef pozisyon",exact:true}).selectOption(jobId);
 async function analyze(id:number){await selector.getByRole("combobox",{name:"Analiz edilecek CV",exact:true}).selectOption(String(id));const response=page.waitForResponse(r=>r.url().endsWith(`/api/candidate/cvs/${id}/analyze`));await selector.getByRole("button",{name:/Başvurmadan analiz et/}).click();const result=await(await response).json();expect(result.cv_id).toBe(id);await expect(page.getByRole("heading",{name:"Analiziniz hazır",exact:true})).toBeVisible();return result;}
 const privateResult=await analyze(first.id);expect((await(await page.request.get("/api/candidate/applications")).json()).items).toHaveLength(0);await analyze(second.id);expect((await(await page.request.get("/api/candidate/applications")).json()).items).toHaveLength(0);await analyze(first.id);
 await page.setViewportSize({width:1440,height:1000});await page.screenshot({path:"../work/private-cv-analysis.png",fullPage:true});
 const apply=page.getByRole("form",{name:"Analiz edilen CV ile başvur"});const response=page.waitForResponse(r=>r.url().endsWith("/api/applications")&&r.request().method()==="POST");await apply.getByRole("button",{name:"Bu CV ile başvur",exact:true}).click();const application=await(await response).json();expect(application.score).toBe(privateResult.score);await expect(page.getByRole("heading",{name:"Başvurunuz kaydedildi.",exact:true})).toBeVisible();
 await candidateTool(page,"CV Kütüphanem");await card(updatedTitle).getByRole("button",{name:"Sil",exact:true}).click();await page.getByRole("group",{name:"Belge silme onayı"}).getByRole("button",{name:"Silme işlemini onayla",exact:true}).click();await expect(page.getByRole("heading",{name:updatedTitle,exact:true})).toHaveCount(0);
 const preserved=await(await page.request.get(`/api/candidate/applications/${application.id}`)).json();expect(preserved.score).toBe(application.score);expect(preserved.cv_filename).toBe("backend.txt");expect((await page.request.get(`/api/candidate/cvs/${first.id}`)).status()).toBe(404);
 await page.getByRole("link",{name:"Pozisyonlar",exact:true}).click();await page.getByRole("button",{name:new RegExp(jobTitle)}).click();await page.getByRole("combobox",{name:"Özgeçmiş kaynağı",exact:true}).selectOption("library");await page.getByRole("combobox",{name:"Kayıtlı CV",exact:true}).selectOption(String(second.id));const directResponse=page.waitForResponse(r=>r.url().endsWith("/api/applications")&&r.request().method()==="POST");await analyzeAndApply(page);expect((await(await directResponse).json()).cv_filename).toBe("veri.txt");expect((await(await page.request.get("/api/candidate/applications")).json()).items).toHaveLength(2);
 expect(errors).toEqual([]);
});
