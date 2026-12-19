import {test,expect,type Page} from "@playwright/test";

const profile={candidate_name:"Defne Ceylan",headline:"Backend Geliştirici",location:"İstanbul",summary:"Kurumsal uygulamalar ve veri servisleri geliştiriyorum.",github_url:"",portfolio_url:"",share_with_recruiters:false,projects:[],certificates:[],languages:[{id:"en",name:"İngilizce",level:"B2"}],version:1,updated_at:null};
const session={name:"Defne Ceylan",email:"defne-notes@example.com",role:"candidate",token:""};
const job={id:10,title:"Backend Geliştirici",department:"Mühendislik",level:"Mid",location:"İstanbul / Hibrit",description:"Python ve SQL ile kurumsal servis geliştirme.",skills:["Python","SQL"],status:"published",version:1,application_count:0};
async function setup(page:Page,role="candidate"){
 const calls:Record<string,number>={};
 await page.route("**/api/**",route=>{
  const path=new URL(route.request().url()).pathname.replace("/api","");calls[path]=(calls[path]??0)+1;
  const data:Record<string,unknown>={
   "/auth/me":{...session,role},"/auth/login":{...session,role},"/auth/register":session,
   "/notifications/unread-count":{unread_count:2,latest_id:20},
   "/candidate/profile":profile,"/candidate/cvs":{items:[],used_bytes:0,max_files:20,max_bytes:50000000},
   "/candidate/interviews":{items:[],next_offset:null},"/candidate/applications":{items:[],next_cursor:null},
   "/candidate/drafts":{items:[]},"/exams":[],"/jobs":[job],
   "/candidate/saved-jobs/ids":{job_ids:[],max_items:100},
   "/notifications":{items:[],unread_count:0,latest_id:0,next_cursor:null},
   "/recruiter/jobs":[job],
  };
  return route.fulfill(path in data?{json:data[path]}:{status:404,json:{detail:"Kontrol kaydı bulunamadı."}});
 });
 return calls;
}

test("candidate login and logo open the summary; clicking its logo refreshes the summary",async({page})=>{
 const calls=await setup(page);
 await page.goto("/giris");
 await page.getByLabel("E-posta adresi").fill(session.email);
 await page.getByLabel("Şifre",{exact:true}).fill("Defne-Notes77!");
 await page.getByRole("button",{name:"Giriş yap",exact:true}).click();
 await expect(page).toHaveURL(/\/aday\/ozet$/);
 await expect(page.getByRole("heading",{name:"Merhaba, Defne.",exact:true})).toBeVisible();
 await expect(page.getByRole("button",{name:"Özeti yenile",exact:true})).toBeEnabled();
 const before=calls["/candidate/profile"];
 await page.getByRole("link",{name:"CvDoJo özetim",exact:true}).click();
 await expect.poll(()=>calls["/candidate/profile"]).toBe(before+1);
 await expect(page).toHaveURL(/\/aday\/ozet$/);
 await page.getByRole("link",{name:"Pozisyonlar",exact:true}).click();
 await page.getByRole("link",{name:"CvDoJo özetim",exact:true}).click();
 await expect(page).toHaveURL(/\/aday\/ozet$/);expect(calls["/auth/logout"]??0).toBe(0);
});

test("account name opens a saved read-only profile and editing stays in Profilim",async({page})=>{
 await setup(page);await page.goto("/aday/ozet");
 await page.getByLabel("Defne Ceylan — kullanıcı menüsü",{exact:true}).click();await page.getByRole("link",{name:"Profilimi önizle",exact:true}).click();
 await expect(page).toHaveURL(/\/aday\/profil\/onizleme$/);
 await expect(page.getByRole("heading",{name:"Profil önizlemem",exact:true})).toBeVisible();
 await expect(page.getByRole("region",{name:"Kaydedilen aday profili"})).toContainText("İngilizce");
 await expect(page.locator("form,input,textarea,select")).toHaveCount(0);
 await page.reload();await expect(page.locator("form,input,textarea,select")).toHaveCount(0);
 await page.getByRole("navigation",{name:"Aday çalışma alanı"}).getByRole("link",{name:"Profilim",exact:true}).click();
 await expect(page.getByRole("form",{name:"Aday profili düzenleme",exact:true})).toBeVisible();
});

test("interview and draft pages always offer a direct return to applications",async({page})=>{
 await setup(page);
 const start=new Date(Date.now()+86400000).toISOString();
 await page.route("**/api/candidate/interviews?*",route=>route.fulfill({json:{items:[{id:7,application_id:20,job_title:job.title,candidate_name:session.name,organizer_name:"İK Ekibi",title:"Teknik görüşme",starts_at:start,ends_at:new Date(Date.parse(start)+3600000).toISOString(),kind:"online",location:"",meeting_url:"https://meet.example.com/review",instructions:"Projenizi hazırlayın.",status:"scheduled",version:1,updated_at:start,attendance:null,attendance_open:false}],next_offset:null}}));
 await page.goto("/aday/mulakatlar");
 await expect(page.getByRole("heading",{name:"Teknik görüşme",exact:true})).toBeVisible();
 await page.getByRole("link",{name:"← Başvurularıma dön",exact:true}).click();await expect(page).toHaveURL(/\/aday\/basvurular$/);
 await page.goto("/aday/taslaklar");await page.getByRole("link",{name:"← Başvurularıma dön",exact:true}).click();await expect(page).toHaveURL(/\/aday\/basvurular$/);
});

test("registration shows live rules and blocks a password that lacks required character types",async({page})=>{
 const calls=await setup(page);await page.goto("/giris");
 await page.getByRole("button",{name:"Aday hesabı oluşturun",exact:true}).click();
 await page.getByLabel("Ad soyad").fill(session.name);await page.getByLabel("E-posta adresi").fill(session.email);
 await page.getByLabel("Şifre",{exact:true}).fill("abcdefghijkl");
 await expect(page.locator(".password-rules li[data-met=true]")).toHaveCount(2);
 await page.getByRole("button",{name:"Aday hesabı oluştur",exact:true}).click();
 await expect(page.locator("#password-error")).toContainText("büyük harf");expect(calls["/auth/register"]??0).toBe(0);
 await page.getByLabel("Şifre",{exact:true}).fill("İyi-Parola123!");
 await expect(page.locator(".password-rules li[data-met=true]")).toHaveCount(5);
 await page.getByRole("button",{name:"Aday hesabı oluştur",exact:true}).click();await expect(page).toHaveURL(/\/aday\/ozet$/);
});

test("three job cards have equal dimensions despite different titles and descriptions",async({page})=>{
 await setup(page,"recruiter");
 await page.route("**/api/recruiter/jobs",route=>route.fulfill({json:[job,{...job,id:11,title:"Veri Analisti",description:"SQL analizi.",skills:["SQL"]},{...job,id:12,title:"Kurumsal Entegrasyonlar ve Çok Katmanlı Uygulamalar İçin Kıdemli Backend Geliştirici",description:"Kurumsal uygulama geliştirme deneyimi. ".repeat(90),skills:["Python","SQL","Docker","Git","FastAPI","REST","Pytest","PostgreSQL"]}]}));
 await page.setViewportSize({width:1440,height:1000});await page.goto("/ik/ilanlar");
 await expect(page.locator(".job-record")).toHaveCount(3);
 for(const width of [1440,768,390]){
  await page.setViewportSize({width,height:1000});
  const boxes=await page.locator(".job-record").evaluateAll(cards=>cards.map(card=>({width:card.getBoundingClientRect().width,height:card.getBoundingClientRect().height})));
  expect(Math.max(...boxes.map(box=>box.width))-Math.min(...boxes.map(box=>box.width))).toBeLessThan(2);
  expect(Math.max(...boxes.map(box=>box.height))-Math.min(...boxes.map(box=>box.height))).toBeLessThan(2);
 }
 await page.setViewportSize({width:1440,height:1000});await page.screenshot({path:"../work/notes-equal-job-cards.png",fullPage:true});
});

test("notification cards distinguish unread items and the new navigation fits mobile",async({page})=>{
 await setup(page);
 const item={id:20,kind:"message",title:"Başvurunuz hakkında yeni mesaj",body:"İK ekibinin paylaştığı görüşme hazırlık bilgilerini inceleyebilirsiniz.",href:"/aday/basvurular/20#mesajlar",created_at:"2026-12-01T10:00:00Z",read_at:null};
 await page.route("**/api/notifications?*",route=>route.fulfill({json:{items:[item,{...item,id:19,kind:"interview",title:"Görüşme tarihi güncellendi",read_at:"2026-12-01T11:00:00Z"}],unread_count:1,latest_id:20,next_cursor:null}}));
 await page.goto("/aday/bildirimler");
 await expect(page.locator('.notification-list article[data-read="false"]')).toHaveCount(1);
 await expect(page.locator('.notification-list article[data-read="true"]')).toHaveCount(1);
 for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
 await page.screenshot({path:"../work/notes-notifications-desktop.png",fullPage:true});await page.setViewportSize({width:390,height:844});await page.screenshot({path:"../work/notes-notifications-mobile.png",fullPage:true});
 await page.getByRole("link",{name:"← Özetime dön",exact:true}).click();await expect(page).toHaveURL(/\/aday\/ozet$/);
});
