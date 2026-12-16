import {execFileSync} from "node:child_process";
import {backendPython} from "./support/python";
import {test,expect} from "@playwright/test";

test("recruiter records a reasoned review and preserves attributed history",async({page})=>{
  test.setTimeout(60000);
  const script=`
import sys,json
sys.path.insert(0,'../backend')
from app.database import Base,engine,SessionLocal
from app.models import User,Job,Application
from app.security import hash_password
Base.metadata.create_all(engine)
with SessionLocal() as db:
    if not db.query(User).filter(User.email=='reviews-hr@example.com').first():
        db.add(User(name='Görüşme İK Uzmanı',email='reviews-hr@example.com',role='recruiter',password_hash=hash_password('Reviews-HR-Password!7')))
    job=Job(title='Görüşme kaydı doğrulaması',department='Mühendislik',level='Junior',location='İstanbul',description='Python ve SQL kullanarak servis geliştiren geliştirici arıyoruz.',skills_json='["Python","SQL"]')
    db.add(job);db.flush()
    item=Application(job_id=job.id,full_name='Görüşme Adayı',email='review-candidate@example.com',cv_filename='cv.txt',cv_text='Python ve SQL ile iş süreçlerini destekleyen servisler geliştirdim.',score=75,skill_score=100,semantic_score=17,stage='basvuru')
    db.add(item);db.commit();print(item.id)
`;
  const id=execFileSync(backendPython,["-c",script],{env:{...process.env,DATABASE_URL:"sqlite:///../work/browser-verification.db"},encoding:"utf8"}).trim();
  const errors:string[]=[];page.on("pageerror",error=>errors.push(error.message));
  await page.goto("/giris");
  await page.getByLabel("E-posta adresi").fill("reviews-hr@example.com");
  await page.getByLabel("Şifre",{exact:true}).fill("Reviews-HR-Password!7");
  await page.getByRole("button",{name:"Giriş yap",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Aday panosu",exact:true})).toBeVisible();
  await page.goto(`/ik/aday/${id}`);await page.getByRole("button",{name:"Karar ve görüşme",exact:true}).click();
  const panel=page.getByRole("region",{name:"İK görüşme ve karar kayıtları"});
  await expect(panel.getByText("Bu başvuru için henüz görüşme kaydı yok.",{exact:false})).toBeVisible();
  const form=panel.getByRole("form",{name:"Yeni görüşme kaydı"});
  await form.getByLabel("Görüşme notu",{exact:false}).fill("Aday API hata yönetimini somut bir proje üzerinden açıkladı.");
  await form.locator("summary").filter({hasText:"Yetkinlik puanları ve ek notlar"}).click();
  const technical=form.getByRole("region",{name:"Teknik bilgi",exact:true});await technical.getByLabel("Ölçüt puanı",{exact:true}).selectOption("4");await technical.getByLabel("Somut gözlem ve dayanak",{exact:true}).fill("API hata yönetimini bir proje örneği üzerinden açıkladı.");
  await form.getByLabel("Güçlü yönler",{exact:false}).fill("Servis tasarımı ve hata yönetimi.");
  await form.getByLabel("Doğrulanacak konular",{exact:false}).fill("Docker dağıtım sorumluluğu doğrulanacak.");
  await form.getByLabel("Değerlendirme kararı",{exact:true}).selectOption("advance");
  const reason=form.getByLabel("Karar gerekçesi",{exact:false});
  await form.getByRole("button",{name:"Görüşme kaydını kaydet",exact:true}).click();
  expect(await reason.evaluate(el=>(el as HTMLTextAreaElement).validity.valueMissing)).toBe(true);
  await reason.fill("Pozisyonun servis geliştirme gereksinimlerini proje örnekleriyle karşıladı.");
  // A failed request preserves the editor, and retry stores only one record.
  await page.route(`**/api/applications/${id}/reviews`,async route=>{if(route.request().method()==="POST"){await route.abort();}else{await route.continue();}});
  await form.getByRole("button",{name:"Görüşme kaydını kaydet",exact:true}).click();
  await expect(panel.getByRole("alert")).toBeVisible();
  await expect(form.getByLabel("Görüşme notu",{exact:false})).toHaveValue("Aday API hata yönetimini somut bir proje üzerinden açıkladı.");
  await page.unroute(`**/api/applications/${id}/reviews`);
  await form.getByRole("button",{name:"Görüşme kaydını kaydet",exact:true}).click();
  await expect(panel.getByRole("status").filter({hasText:"Görüşme kaydı kaydedildi."})).toBeVisible();
  await expect(panel.getByText("Görüşme İK Uzmanı",{exact:true})).toBeVisible();
  await expect(panel.locator(".review-entry")).toHaveCount(1);
  await expect(form.getByLabel("Görüşme notu",{exact:false})).toHaveValue("");
  await page.reload();
  await expect(panel.getByText("Pozisyonun servis geliştirme gereksinimlerini proje örnekleriyle karşıladı.",{exact:true})).toBeVisible();
  await expect(page.getByRole("combobox",{name:"Aşama",exact:true})).toHaveValue("basvuru");
  await page.setViewportSize({width:1440,height:1000});
  await panel.screenshot({path:"../work/reviews-desktop.png"});
  await form.getByLabel("Görüşme notu",{exact:false}).fill("İkinci görüşmede adayın dağıtım ve izleme sorumlulukları doğrulandı.");
  await form.getByRole("button",{name:"Görüşme kaydını kaydet",exact:true}).click();
  await expect(panel.locator(".review-entry")).toHaveCount(2);
  await expect(panel.locator(".review-entry").first()).toContainText("İkinci görüşmede");
  await panel.locator(".review-entry").last().locator("summary").click();
  await expect(panel.getByText("Pozisyonun servis geliştirme gereksinimlerini proje örnekleriyle karşıladı.",{exact:true})).toBeVisible();
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await panel.screenshot({path:"../work/reviews-mobile.png"});
  await page.setViewportSize({width:1440,height:1000});
  const timeline=page.getByRole("region",{name:"Başvuru süreç geçmişi"});
  await page.getByRole("button",{name:"Mesajlar ve geçmiş",exact:true}).click();
  await expect(timeline.getByRole("heading",{name:"Görüşme değerlendirmesi",exact:true})).toHaveCount(2);
  await page.getByRole("button",{name:"Karar ve görüşme",exact:true}).click();
  const stage=page.getByRole("combobox",{name:"Aşama",exact:true});
  await stage.selectOption("mulakat");
  let dialog=page.getByRole("dialog",{name:"Aşama değişikliğini kaydedin"});
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button",{name:"Vazgeç",exact:true}).click();
  await expect(stage).toHaveValue("basvuru");
  await stage.selectOption("mulakat");
  dialog=page.getByRole("dialog",{name:"Aşama değişikliğini kaydedin"});
  await dialog.getByLabel("Değişiklik gerekçesi").fill("API deneyimi proje örnekleriyle doğrulandığı için teknik görüşme planlandı.");
  await dialog.getByRole("button",{name:"Değişikliği kaydet",exact:true}).click();
  await expect(dialog).toHaveCount(0);
  await expect(stage).toHaveValue("mulakat");
  await page.getByRole("button",{name:"Mesajlar ve geçmiş",exact:true}).click();
  await expect(timeline.getByText("API deneyimi proje örnekleriyle doğrulandığı için teknik görüşme planlandı.",{exact:true})).toBeVisible();
  await page.reload();
  await expect(timeline.getByRole("heading",{name:"Aşama değiştirildi",exact:true})).toHaveCount(1);
  await timeline.screenshot({path:"../work/process-timeline-desktop.png"});
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await timeline.screenshot({path:"../work/process-timeline-mobile.png"});
  await page.goto("/ik");
  await page.getByRole("button",{name:"Aşama panosu",exact:true}).click();
  const card=page.locator("article").filter({has:page.locator(`a[href="/ik/aday/${id}"]`)});
  await card.getByRole("combobox",{name:"Aşama",exact:true}).selectOption("teklif");
  dialog=page.getByRole("dialog",{name:"Aşama değişikliğini kaydedin"});
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Değişiklik gerekçesi").fill("Görüşme bulguları ve pozisyon gereksinimleri doğrultusunda teklif aşamasına geçildi.");
  await dialog.getByRole("button",{name:"Değişikliği kaydet",exact:true}).click();
  await expect(dialog).toHaveCount(0);
  await page.goto(`/ik/aday/${id}`);await page.getByRole("button",{name:"Karar ve görüşme",exact:true}).click();
  await expect(stage).toHaveValue("teklif");
  await page.getByRole("button",{name:"Mesajlar ve geçmiş",exact:true}).click();
  await expect(timeline.getByRole("heading",{name:"Aşama değiştirildi",exact:true})).toHaveCount(2);
  await page.setViewportSize({width:1440,height:1000});
  await page.goto("/ik");
  await page.getByRole("button",{name:"Aşama panosu",exact:true}).click();
  const dragCard=page.locator("article").filter({has:page.locator(`a[href="/ik/aday/${id}"]`)});
  const transfer=await page.evaluateHandle(()=>new DataTransfer());
  await dragCard.dispatchEvent("dragstart",{dataTransfer:transfer});
  await page.getByRole("region",{name:"Ön eleme aşaması",exact:true}).dispatchEvent("drop",{dataTransfer:transfer});
  dialog=page.getByRole("dialog",{name:"Aşama değişikliğini kaydedin"});
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Değişiklik gerekçesi").fill("Ek teknik kanıtları değerlendirmek için başvuru yeniden ön eleme aşamasına alındı.");
  await dialog.getByRole("button",{name:"Değişikliği kaydet",exact:true}).click();
  await expect(dialog).toHaveCount(0);
  await page.goto(`/ik/aday/${id}`);await page.getByRole("button",{name:"Karar ve görüşme",exact:true}).click();
  await expect(stage).toHaveValue("on_eleme");
  await page.getByRole("button",{name:"Mesajlar ve geçmiş",exact:true}).click();
  await expect(timeline.getByRole("heading",{name:"Aşama değiştirildi",exact:true})).toHaveCount(3);
  expect(errors).toEqual([]);
});
