import {candidateTool} from "./support/flow";
import {execFileSync} from "node:child_process";
import {backendPython} from "./support/python";
import {test,expect} from "@playwright/test";

test("candidate compares two own CVs with evidence without applying",async({page})=>{
 test.setTimeout(60000);const marker=String(Date.now());
 const script=`
import sys
sys.path.insert(0,'../backend')
from app.database import Base,engine,SessionLocal
from app.models import Job
Base.metadata.create_all(engine)
with SessionLocal() as db:
    job=Job(title=sys.argv[1],department='Mühendislik',level='Junior',description='Python ve SQL ile backend servisleri geliştirin.',skills_json='["Python","SQL"]',status='published')
    db.add(job);db.commit();print(job.id)
`;
 const jobId=execFileSync(backendPython,["-c",script,`Belge Kıyaslama ${marker}`],{env:{...process.env,DATABASE_URL:"sqlite:///../work/browser-verification.db"},encoding:"utf8"}).trim();
 const errors:string[]=[];page.on("pageerror",e=>errors.push(e.message));
 await page.goto("/giris");await page.getByRole("button",{name:"Aday hesabı oluşturun",exact:true}).click();
 await page.getByLabel("Ad soyad").fill("CV Karşılaştırma Adayı");await page.getByLabel("E-posta adresi").fill(`comparison-${marker}@example.com`);await page.getByLabel("Şifre",{exact:true}).fill("CV-Comparison-Password!7");await page.getByRole("button",{name:"Aday hesabı oluştur",exact:true}).click();await expect(page).toHaveURL(/\/aday\/ozet$/);await page.getByRole("link",{name:"Pozisyonlar",exact:true}).click();
 await candidateTool(page,"CV Kütüphanem");await page.getByRole("link",{name:"İki CV’yi karşılaştır ↗",exact:true}).click();await expect(page.getByRole("heading",{name:"Karşılaştırmak için iki CV kaydedin."})).toBeVisible();await page.getByRole("link",{name:"CV ekle ↗",exact:true}).click();
 const upload=page.getByRole("form",{name:"CV kütüphanesine yükle"});
 async function add(title:string,content:string){await upload.getByLabel("Belge adı",{exact:true}).fill(title);await upload.getByLabel("CV dosyası",{exact:true}).setInputFiles({name:title+".txt",mimeType:"text/plain",buffer:Buffer.from(content)});const response=page.waitForResponse(r=>r.url().endsWith("/api/candidate/cvs")&&r.request().method()==="POST");await upload.getByRole("button",{name:"CV’yi kaydet",exact:true}).click();const body=await(await response).json();await expect(page.getByRole("heading",{name:title,exact:true})).toBeVisible();return body.document.id;}
 const first=await add("Referans Belge","Python ile backend servisleri geliştirdim.");const second=await add("Güncel Belge","Python ile backend servisleri geliştirdim.\nSQL ile raporlama projesi hazırladım.");
 await page.getByRole("link",{name:"İki CV’yi karşılaştır ↗",exact:true}).click();const form=page.getByRole("form",{name:"İki CV karşılaştırma"});await form.getByLabel("Birinci CV · Referans",{exact:true}).selectOption(String(first));await form.getByLabel("İkinci CV · Karşılaştırılan",{exact:true}).selectOption(String(second));await form.getByLabel("Hedef pozisyon",{exact:true}).selectOption(jobId);
 async function compare(){const response=page.waitForResponse(r=>r.url().endsWith("/api/candidate/cvs/compare"));await form.getByRole("button",{name:/CV’leri karşılaştır/}).click();const res=await response;expect(res.status()).toBe(200);await expect(page.getByRole("heading",{name:"Metinde ne değişti?",exact:true})).toBeVisible();return res.json();}
 const result=await compare();expect(result.differences.skill_contribution_delta).toBe(35);const region=page.getByRole("region",{name:"CV karşılaştırma sonucu",exact:true});const sql=region.getByRole("row").filter({has:page.getByRole("rowheader",{name:/^SQL/})});await expect(sql).toContainText("Yeni eşleşme");await expect(sql.locator("mark")).toHaveText("SQL");
 await page.getByLabel("Sadece değişen yetkinlikleri göster",{exact:true}).check();await expect(region.getByRole("rowheader",{name:/^Python/})).toHaveCount(0);await expect(sql).toBeVisible();
 await page.setViewportSize({width:1440,height:1000});await page.screenshot({path:"../work/cv-comparison-desktop.png",fullPage:true});await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);const scroll=page.getByRole("region",{name:"İki CV’nin yan yana değerlendirmesi"});expect(await scroll.evaluate(el=>el.scrollWidth>el.clientWidth)).toBe(true);await page.screenshot({path:"../work/cv-comparison-mobile.png",fullPage:true});
 await form.getByLabel("Birinci CV · Referans",{exact:true}).selectOption(String(second));await expect(region).toHaveCount(0);await expect(form.getByLabel("İkinci CV · Karşılaştırılan",{exact:true})).toHaveValue("");await form.getByLabel("İkinci CV · Karşılaştırılan",{exact:true}).selectOption(String(first));const reversed=await compare();expect(reversed.differences.score_delta).toBe(-result.differences.score_delta);await expect(sql).toContainText("Eşleşme kaldırıldı");
 expect((await(await page.request.get("/api/candidate/applications")).json()).items).toHaveLength(0);
 await region.getByRole("link",{name:"Bu CV’yi ayrıntılı incele ↗",exact:true}).first().click();const single=page.getByRole("form",{name:"Başvurmadan CV analizi"});await expect(single.getByRole("combobox",{name:"Analiz edilecek CV",exact:true})).toHaveValue(String(second));await expect(single.getByRole("combobox",{name:"Hedef pozisyon",exact:true})).toHaveValue(jobId);expect(errors).toEqual([]);
});
