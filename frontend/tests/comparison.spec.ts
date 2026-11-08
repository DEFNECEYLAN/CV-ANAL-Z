import {execFileSync} from "node:child_process";
import path from "node:path";
import {test,expect} from "@playwright/test";

test("recruiter selects 2–3 applicants from one job and compares evidence", async ({page}) => {
  test.setTimeout(60000);
  const marker=String(Date.now());
  const script = `
import sys,json
sys.path.insert(0,'../backend')
from app.database import Base,engine,SessionLocal
from app.models import User,Job,Application,Assessment
from app.security import hash_password
from app.matcher import match_cv
Base.metadata.create_all(engine)
marker=sys.argv[1]
with SessionLocal() as db:
    email='comparison-hr@example.com'
    if not db.query(User).filter(User.email==email).first():
        db.add(User(name='Karşılaştırma İK',email=email,role='recruiter',password_hash=hash_password('Comparison-HR-Password!')))
    job=Job(title='Karşılaştırma '+marker,department='Mühendislik',level='Junior',location='İstanbul',description='FastAPI, Python ve SQL uygulamaları geliştiren, Docker bilgisi olan aday arıyoruz.',skills_json=json.dumps(['Python','SQL','Docker']))
    other=Job(title='Diğer pozisyon '+marker,department='Veri',level='Junior',location='Ankara',description='Veri analizi projelerinde SQL ve Python uygulamaları geliştirin.',skills_json=json.dumps(['SQL']))
    db.add_all([job,other]);db.flush()
    ids=[]
    for index,cv in enumerate(['FastAPI ile servis geliştirdim. SQL sorguları yazdım ve performansını ölçtüm.','Python ve SQL ile verileri işledim. Docker kullanarak servisleri dağıttım.','Python ile servis geliştirdim. Git kullanarak yazılım projelerini yönettim.','SQL sorguları ile raporlama ve veri işleme projeleri geliştirdim.','Python kullanarak farklı raporlama sistemleri geliştirdim.']):
        target=other if index==4 else job
        matched=match_cv(cv,target.description,json.loads(target.skills_json))
        item=Application(job_id=target.id,full_name=f'Aday {marker}-{index+1}',email=f'candidate-{index}@example.com',cv_filename='cv.txt',cv_text=cv,sections_json='{}',score=matched['score'],skill_score=matched['skill_score'],semantic_score=matched['semantic_score'],matched_json=json.dumps(matched['matched_skills']),missing_json=json.dumps(matched['missing_skills']),extra_json='[]',summary=matched['summary'],stage='basvuru')
        db.add(item);db.flush();ids.append(item.id)
        if index==1:
            db.add(Assessment(application_id=item.id,level='Junior',status='submitted',score=0,duration_seconds=480))
    db.commit()
    print(json.dumps({'job_id':job.id,'other_job_id':other.id,'ids':ids}))
`;
  const fixture=JSON.parse(execFileSync(path.resolve("../backend/.venv/Scripts/python.exe"),["-c",script,marker],{env:{...process.env,DATABASE_URL:"sqlite:///../work/browser-verification.db"},encoding:"utf8"}));
  const name=(index:number)=>`Aday ${marker}-${index}`;
  const checkbox=(index:number)=>page.getByRole("checkbox",{name:`Karşılaştırmaya ekle: ${name(index)} · başvuru ${fixture.ids[index-1]}`,exact:true});
  const errors:string[]=[];page.on("pageerror",error=>errors.push(error.message));
  await page.goto("/giris");
  await page.getByLabel("E-posta adresi").fill("comparison-hr@example.com");
  await page.getByLabel("Şifre",{exact:true}).fill("Comparison-HR-Password!");
  await page.getByRole("button",{name:"Giriş yap",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Aday panosu",exact:true})).toBeVisible();
  await checkbox(1).check();
  await expect(checkbox(5)).toBeDisabled();
  await expect(page.getByRole("button",{name:"Seçilenleri karşılaştır",exact:true})).toBeDisabled();
  await checkbox(2).check();
  await checkbox(3).check();
  await expect(checkbox(4)).toBeDisabled();
  await page.getByRole("button",{name:`${name(3)} seçimini kaldır`,exact:true}).click();
  await expect(checkbox(4)).toBeEnabled();
  await page.getByRole("link",{name:/Seçilenleri karşılaştır/}).click();
  const table=page.getByRole("table");
  await expect(page.getByRole("heading",{name:"Aday karşılaştırması",exact:true})).toBeVisible();
  await expect(table.getByRole("columnheader")).toHaveCount(3);
  await expect(table.getByRole("link",{name:new RegExp(name(1))})).toBeVisible();
  await expect(table.getByText("İlişkili teknolojiden çıkarım",{exact:true})).toBeVisible();
  const examRow=table.getByRole("row").filter({has:page.getByRole("rowheader",{name:"Sınav sonucu",exact:true})});
  await expect(examRow.getByText("Sınav atanmamış",{exact:false})).toBeVisible();
  await expect(examRow.getByText("0 / 100",{exact:true})).toBeVisible();
  await table.getByText("CV kanıtını göster",{exact:true}).first().click();
  await expect(table.locator("mark").first()).toHaveText("FastAPI");
  await page.setViewportSize({width:1440,height:1000});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:"../work/comparison-desktop.png",fullPage:true});
  await page.reload();
  await expect(page.getByRole("table")).toBeVisible();
  await page.goto(`/ik/karsilastir?adaylar=${fixture.ids.slice(0,3).join(",")}`);
  await expect(page.getByRole("table").getByRole("columnheader")).toHaveCount(4);
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:"../work/comparison-mobile.png",fullPage:true});
  await page.goto(`/ik/karsilastir?adaylar=${fixture.ids[0]},${fixture.ids[4]}`);
  await expect(page.getByRole("alert").filter({hasText:"Yalnızca aynı pozisyona"})).toBeVisible();
  await page.goto("/ik/karsilastir?adaylar=1,1");
  await expect(page.getByRole("alert").filter({hasText:"2 veya 3 adayı seçin"})).toBeVisible();
  await page.goto("/ik");
  await page.getByLabel("Pozisyon filtresi",{exact:true}).selectOption(String(fixture.job_id));
  await expect(checkbox(1)).toBeVisible();
  await expect(checkbox(5)).toHaveCount(0);
  await checkbox(1).check();
  await page.getByLabel("Pozisyon filtresi",{exact:true}).selectOption(String(fixture.other_job_id));
  await expect(page.getByText(/0\/3 başvuru seçildi/)).toBeVisible();
  expect(errors).toEqual([]);
});
