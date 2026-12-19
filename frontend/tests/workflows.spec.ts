import {acceptedPrivacyState} from "./support/privacy";
import {analyzeAndApply} from "./support/flow";
import {execFileSync} from "node:child_process";
import {backendPython} from "./support/python";
import {test, expect} from "@playwright/test";

test("responsive home and protected candidate workflow", async ({page}) => {
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto("/");
  await expect(page.getByRole("heading",{level:1})).toContainText("Potansiyelinizi görün");
  await page.screenshot({path:"../work/home-desktop.png",fullPage:true});
  for (const width of [390,768,1440]) {
    await page.setViewportSize({width,height:900});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:"../work/home-mobile.png",fullPage:true});
  await page.getByRole("link",{name:/Pozisyonları inceleyin/}).click();
  await expect(page).toHaveURL(/giris/);
  await page.getByRole("button",{name:"Aday hesabı oluşturun",exact:true}).click();
  await page.getByLabel("Ad soyad").fill("Browser Verification");
  await page.getByLabel("E-posta adresi").fill(`browser-${Date.now()}@example.com`);
  await page.getByLabel("Şifre",{exact:true}).fill("Browser-Secure-Password!7");
  await page.getByRole("button",{name:"Aday hesabı oluştur",exact:true}).click();await expect(page).toHaveURL(/\/aday\/ozet$/);await page.getByRole("link",{name:"Pozisyonlar",exact:true}).click();
  await expect(page).toHaveURL(/aday/);
  await expect(page).toHaveURL(/aday$/);
  await page.getByRole("link",{name:"Pozisyonlar",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Size uygun pozisyonu seçin."})).toBeVisible();
  expect(await page.evaluate(()=>document.cookie.includes("cvdojo_session"))).toBe(false);
  await page.locator(".workspace-account-menu > summary").click();await page.getByRole("button",{name:"Oturumu kapat"}).click();
  await expect(page).toHaveURL(/giris/);
  await page.goto("/ik");
  await expect(page).toHaveURL(/giris/);
  expect(errors).toEqual([]);
});


test("candidate and recruiter can inspect evidence and score contributions", async ({page, browser}) => {
  const title = `Analiz Doğrulama ${Date.now()}`;
  const fixture = `
import sys
sys.path.insert(0, '../backend')
from app.database import Base, engine, SessionLocal
from app.models import User, Job
from app.security import hash_password
import json
Base.metadata.create_all(engine)
with SessionLocal() as db:
    if not db.query(User).filter(User.email == 'verification-hr@example.com').first():
        db.add(User(name='İK Doğrulama', email='verification-hr@example.com', role='recruiter', password_hash=hash_password('Verification-HR-Password!7')))
    db.add(Job(status="published",title=sys.argv[1],department='Mühendislik',level='Junior',location='İstanbul',description='FastAPI ve SQL servisleri geliştiren, Docker bilgisine sahip geliştirici arıyoruz.',skills_json=json.dumps(['FastAPI','Python','SQL','Docker'])))
    db.commit()
`;
  execFileSync(backendPython, ["-c",fixture,title], {env:{...process.env,DATABASE_URL:"sqlite:///../work/browser-verification.db"}});
  await page.goto("/giris");
  await page.getByRole("button",{name:"Aday hesabı oluşturun",exact:true}).click();
  await page.getByLabel("Ad soyad").fill("Analiz Adayı");
  await page.getByLabel("E-posta adresi").fill(`analysis-${Date.now()}@example.com`);
  await page.getByLabel("Şifre",{exact:true}).fill("Analysis-Candidate-Password!7");
  await page.getByRole("button",{name:"Aday hesabı oluştur",exact:true}).click();await expect(page).toHaveURL(/\/aday\/ozet$/);await page.getByRole("link",{name:"Pozisyonlar",exact:true}).click();
  await page.getByRole("link",{name:"Pozisyonlar",exact:true}).click();
  await page.getByRole("button",{name:new RegExp(title)}).click();
  await page.getByLabel("Özgeçmiş (PDF, DOCX, TXT)").setInputFiles({name:"ozgecmis.txt",mimeType:"text/plain",buffer:Buffer.from("Deneyim\nFastAPI ile servisler geliştirdim.\nSQL sorgularını iyileştirdim.\nGit ile sürüm yönetimi yaptım.")});
  const responsePromise=page.waitForResponse(r=>r.url().endsWith("/api/applications") && r.request().method()==="POST");
  await analyzeAndApply(page);
  const response=await responsePromise;
  expect(response.ok()).toBe(true);
  const application=await response.json();
  await page.getByText("Analizin dayanakları ve ayrıntılar",{exact:true}).click();
  const report=page.getByRole("region",{name:"CV analizinin gerekçeleri"});
  await expect(report.getByRole("heading",{name:"Puanın arkasında ne var?"})).toBeVisible();
  await expect(report.getByText("İlişkili teknolojiden çıkarım",{exact:true})).toBeVisible();
  await expect(report.locator("mark").first()).toHaveText("FastAPI");
  await expect(report.getByText("CV’de kanıt bulunamadı",{exact:true})).toBeVisible();
  await report.getByText("Yöntem ve sınırlar",{exact:true}).click();
  await expect(report.getByText(/Eğitim ve deneyim süresi ayrıca puanlanmaz/)).toBeVisible();
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({path:"../work/analysis-candidate-mobile.png",fullPage:true});
  const context=await browser.newContext({storageState:acceptedPrivacyState,viewport:{width:1440,height:1000}});
  const hr=await context.newPage();
  await hr.goto("/giris");
  await hr.getByLabel("E-posta adresi").fill("verification-hr@example.com");
  await hr.getByLabel("Şifre",{exact:true}).fill("Verification-HR-Password!7");
  await hr.getByRole("button",{name:"Giriş yap",exact:true}).click();
  await expect(hr).toHaveURL(/\/ik$/);
  await expect(hr.getByRole("heading",{name:"Aday panosu",exact:true})).toBeVisible();
  await hr.goto(`/ik/aday/${application.id}`);
  await hr.getByText("Analiz dayanakları, yetkinlik açığı ve CV metni",{exact:true}).click();
  const hrReport=hr.getByRole("region",{name:"CV analizinin gerekçeleri"});
  await expect(hrReport.getByRole("heading",{name:"Python",exact:true})).toBeVisible();
  await expect(hrReport.getByText("İlişkili teknolojiden çıkarım",{exact:true})).toBeVisible();
  await hr.screenshot({path:"../work/analysis-recruiter.png",fullPage:true});
  await context.close();
});
