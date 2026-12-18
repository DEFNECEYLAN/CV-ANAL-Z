import {acceptedPrivacyState} from "./support/privacy";
import {execFileSync} from "node:child_process";
import {backendPython} from "./support/python";
import {test,expect,type Page} from "@playwright/test";

test("application conversation preserves retries, safely renders text and records visible-message receipts",async({page,browser})=>{
 test.setTimeout(90000);const marker=String(Date.now());const password="Messages-Workflow-Password!7";
 const script=`
import sys,json
sys.path.insert(0,'../backend')
from app.database import Base,engine,SessionLocal
from app.models import Job,User,Application
from app.security import hash_password,issue_session
from fastapi import Response
from http.cookies import SimpleCookie
from app.job_workflow import snapshot
Base.metadata.create_all(engine)
with SessionLocal() as db:
    users=[User(name=name,email=prefix+'-'+sys.argv[1]+'@example.com',role=role,password_hash=hash_password('Messages-Workflow-Password!7')) for name,prefix,role in [('İletişim İK Uzmanı','message-hr','recruiter'),('İletişim Adayı','message-candidate','candidate'),('Diğer Aday','message-other','candidate')]]
    db.add_all(users);db.flush()
    job=Job(title='Backend Mühendisi',department='Mühendislik',level='Junior',description='Python ve SQL servis geliştirme',skills_json='["Python","SQL"]',status='published')
    db.add(job);db.flush()
    applications=[Application(job_id=job.id,candidate_user_id=users[1].id,full_name=users[1].name,email=users[1].email,cv_filename='backend.txt',cv_text='Python ve SQL ile kurum içi servis geliştirme deneyimi.',job_snapshot_json=json.dumps(snapshot(job)),stage='basvuru') for _ in range(2)]
    db.add_all(applications);db.commit()
    ids=[a.id for a in applications];cookies={}
    for key,user in [('hr',users[0]),('other',users[2])]:
        response=Response();issue_session(user,response,db)
        cookie=SimpleCookie();cookie.load(response.headers['set-cookie']);cookies[key]=cookie['cvdojo_session'].value
    print(json.dumps({'ids':ids,'cookies':cookies}))
`;
 const fixture=JSON.parse(execFileSync(backendPython,["-c",script,marker],{env:{...process.env,DATABASE_URL:"sqlite:///../work/browser-verification.db"},encoding:"utf8"}).trim());const [id,another]=fixture.ids;
 const errors:string[]=[];page.on("pageerror",e=>errors.push(e.message));
 async function login(target:Page,prefix:string){await target.goto("/giris");await target.getByLabel("E-posta adresi").fill(`${prefix}-${marker}@example.com`);await target.getByLabel("Şifre",{exact:true}).fill(password);await target.getByRole("button",{name:"Giriş yap",exact:true}).click();await expect(target).toHaveURL(prefix==="message-hr"?/\/ik$/:/\/aday\/ozet$/);}
 await login(page,"message-candidate");await page.goto(`/aday/basvurular/${id}`);const candidatePanel=page.getByRole("region",{name:"Başvuru mesajları",exact:true});await expect(candidatePanel.getByText("Bu başvuru için henüz mesaj yok. İlk mesajınızla konuşmayı başlatabilirsiniz.",{exact:true})).toBeVisible();const candidateForm=candidatePanel.getByRole("form",{name:"Başvuruya mesaj gönder",exact:true});
 const text='<img src=x onerror="window.messageXss=true">\nGörüşme için hangi proje belgelerini hazırlamam gerekiyor?';await candidateForm.getByLabel("İK ekibine mesajınız",{exact:true}).fill(text);
 // The server accepts this send, but the browser loses its acknowledgement.
 await page.route(`**/api/applications/${id}/messages`,async route=>{if(route.request().method()==="POST"){await route.fetch();await route.abort();}else await route.continue();});await candidateForm.getByRole("button",{name:/Mesajı gönder/}).click();await expect(candidateForm.getByRole("alert")).toBeVisible();await expect(candidateForm.getByLabel("İK ekibine mesajınız",{exact:true})).toHaveValue(text);await page.unroute(`**/api/applications/${id}/messages`);
 await candidateForm.getByRole("button",{name:/Mesajı gönder/}).click();await expect(candidateForm.getByRole("status")).toHaveText("Mesajınız gönderildi.");await expect(candidatePanel.locator(".message-thread>li")).toHaveCount(1);await expect(candidatePanel.getByText(text,{exact:true})).toBeVisible();expect(await page.evaluate(()=>Reflect.get(window,"messageXss"))).toBeUndefined();await expect(candidatePanel.locator(".message-thread img")).toHaveCount(0);const initial=await(await page.request.get(`/api/applications/${id}/messages`)).json();expect(initial.items).toHaveLength(1);expect(initial.items[0].read_by_recipient).toBe(false);
 const hrContext=await browser.newContext({storageState:acceptedPrivacyState,baseURL:"http://127.0.0.1:3010"});await hrContext.addCookies([{name:"cvdojo_session",value:fixture.cookies.hr,url:"http://127.0.0.1:3010",httpOnly:true,sameSite:"Strict"}]);const hr=await hrContext.newPage();hr.on("pageerror",e=>errors.push(e.message));await hr.goto(`/ik/aday/${id}`);await hr.getByRole("button",{name:"Mesajlar ve geçmiş",exact:true}).click();const hrPanel=hr.getByRole("region",{name:"Başvuru mesajları",exact:true});await hrPanel.getByText(text,{exact:true}).scrollIntoViewIfNeeded();
 await expect.poll(async()=>{const result=await(await page.request.get(`/api/applications/${id}/messages`)).json();return result.items[0].read_by_recipient;}).toBe(true);await candidatePanel.getByRole("button",{name:"Mesajları yenile",exact:true}).click();await expect(candidatePanel.locator(".message-receipt")).toHaveText("Okundu");
 const hrForm=hrPanel.getByRole("form",{name:"Başvuruya mesaj gönder",exact:true});const reply="API projenizin mimari özeti ve hata yönetimi örneklerini hazırlamanız yeterli.";await hrForm.getByLabel("Adaya mesajınız",{exact:true}).fill(reply);await hrForm.getByRole("button",{name:/Mesajı gönder/}).click();await expect(hrForm.getByRole("status")).toHaveText("Mesajınız gönderildi.");
 await candidatePanel.getByRole("button",{name:"Mesajları yenile",exact:true}).click();await candidatePanel.getByText(reply,{exact:true}).scrollIntoViewIfNeeded();await expect.poll(async()=>{const result=await(await hr.request.get(`/api/applications/${id}/messages`)).json();return result.items[result.items.length-1].read_by_recipient;}).toBe(true);await hrPanel.getByRole("button",{name:"Mesajları yenile",exact:true}).click();await expect(hrPanel.locator(".message-receipt")).toHaveText("Okundu");
 await page.setViewportSize({width:1440,height:1000});await candidatePanel.screenshot({path:"../work/messages-candidate-desktop.png"});await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await candidatePanel.screenshot({path:"../work/messages-candidate-mobile.png"});await page.reload();await expect(candidatePanel.getByText(reply,{exact:true})).toBeVisible();await expect(candidatePanel.locator(".message-thread>li")).toHaveCount(2);
 await page.goto(`/aday/basvurular/${another}`);await expect(candidatePanel.getByText("Bu başvuru için henüz mesaj yok. İlk mesajınızla konuşmayı başlatabilirsiniz.",{exact:true})).toBeVisible();await expect(candidatePanel.locator(".message-thread>li")).toHaveCount(0);
 const otherContext=await browser.newContext({storageState:acceptedPrivacyState,baseURL:"http://127.0.0.1:3010"});await otherContext.addCookies([{name:"cvdojo_session",value:fixture.cookies.other,url:"http://127.0.0.1:3010",httpOnly:true,sameSite:"Strict"}]);const other=await otherContext.newPage();expect((await other.request.get(`/api/applications/${id}/messages`)).status()).toBe(404);expect((await other.request.post(`/api/applications/${id}/messages/read`,{headers:{"X-CVDoJo-Request":"1"},data:{message_ids:[initial.items[0].id]}})).status()).toBe(404);
 await hrContext.close();await otherContext.close();expect(errors).toEqual([]);
});
