import {test,expect,type Page} from "@playwright/test";

const profile={candidate_name:"Kontrol Adayı",headline:"",location:"",summary:"",github_url:"",portfolio_url:"",share_with_recruiters:false,projects:[],certificates:[],languages:[],version:1,updated_at:null};
const cvDocument={id:7,title:"Güncel özgeçmiş",filename:"cv.txt",byte_size:120,created_at:"2026-12-01T10:00:00Z"};
const library={items:[cvDocument],used_bytes:120,max_files:20,max_bytes:50*1024*1024,max_file_bytes:5*1024*1024};
const job={id:10,title:"Backend Geliştirici",department:"Mühendislik",level:"Junior",location:"İstanbul / Hibrit",description:"Python ve SQL ile kurumsal servis geliştirme.",skills:["Python","SQL"],status:"published",version:1,application_count:1};
const row={id:20,job_id:10,job_title:job.title,full_name:"Deniz Aday",email:"deniz@example.com",stage:"basvuru",created_at:"2026-12-01T10:00:00Z",score:78,exam_id:null,exam_score:null,exam_status:null};
const report={generated_at:"2026-12-01T10:00:00Z",start:null,end:null,total_applications:1,outcomes:{offers:0,rejected:0,withdrawn:0},stages:[{stage:"basvuru",count:1,average_current_wait_days:2,measured_wait_count:1,average_completed_days:null,completed_transitions:0}],jobs:[{job_id:10,title:job.title,applications:1,active:1,interviews:0,offers:0,rejected:0,withdrawn:0}]};

async function setup(page:Page,role="candidate"){
 await page.route("**/api/**",route=>{
  const path=new URL(route.request().url()).pathname.replace("/api","");
  const data:Record<string,unknown>={
   "/auth/me":{name:"Kontrol Adayı",email:"review@example.com",role,token:""},
   "/notifications/unread-count":{unread_count:0},
   "/notifications":{items:[],unread_count:0,latest_id:0,next_cursor:null},
   "/candidate/profile":profile,"/candidate/cvs":library,
   "/candidate/interviews":{items:[],next_offset:null},
   "/recruiter/jobs":[job],"/recruiter/reports":report,
   "/applications":[row],"/stats":{jobs:1,applications:1,average_score:78,advanced:0},
  };
  return route.fulfill(path in data?{json:data[path]}:{status:404,json:{detail:"Kontrol kaydı bulunamadı."}});
 });
}

test("edited report filters prevent exporting a report for the previous selection",async({page})=>{
 await setup(page,"recruiter");
 await page.goto("/ik/raporlar");
 const csv=page.getByRole("button",{name:"CSV indir",exact:true});
 await expect(csv).toBeEnabled();
 await page.getByLabel("Başvuru başlangıç tarihi",{exact:true}).fill("2026-11-01");
 await expect(csv).toBeDisabled();
 await expect(page.getByRole("status").filter({hasText:"Filtreler değişti"})).toBeVisible();
 await page.getByRole("button",{name:"Raporu getir",exact:true}).click();
 await expect(csv).toBeEnabled();
 await page.getByLabel("Başvuru bitiş tarihi",{exact:true}).fill("2026-10-01");
 await page.getByRole("button",{name:"Raporu getir",exact:true}).click();
 await expect(page.getByRole("alert").filter({hasText:"Başlangıç tarihi"})).toBeFocused();
 await expect(page.getByRole("heading",{name:"Nerede bekleme var?",exact:true})).toBeVisible();
});

test("a confirmed CV upload remains confirmed when refreshing its list fails",async({page})=>{
 await setup(page);let writes=0,reads=0;
 await page.route("**/api/candidate/cvs",route=>{
  if(route.request().method()==="POST"){writes++;return route.fulfill({status:201,json:{document:cvDocument,already_exists:false}});}
  reads++;return route.fulfill(reads===2?{status:503,json:{detail:"Liste geçici olarak alınamıyor."}}:{json:{...library,items:reads===1?[]:[cvDocument],used_bytes:reads===1?0:120}});
 });
 await page.goto("/aday/cvler");
 const file=page.getByLabel("CV dosyası",{exact:true});await expect(file).toBeEnabled();
 await file.setInputFiles({name:"cv.exe",mimeType:"application/octet-stream",buffer:Buffer.from("invalid")});
 await expect(page.getByRole("alert").filter({hasText:"PDF, DOCX veya TXT"})).toBeVisible();expect(writes).toBe(0);
 await page.getByLabel("Belge adı",{exact:true}).fill("Güncel özgeçmiş");
 await file.setInputFiles({name:"cv.txt",mimeType:"text/plain",buffer:Buffer.from("Python SQL")});
 await page.getByRole("button",{name:/CV’yi kaydet/}).click();
 await expect(page.getByRole("status").filter({hasText:"CV kütüphanenize eklendi"})).toBeVisible();
 await expect(page.getByRole("alert").filter({hasText:"İşleminiz kaydedildi"})).toBeVisible();
 await expect(page.getByRole("article",{name:cvDocument.title,exact:true})).toBeVisible();
 await expect(file).toHaveValue("");
 await page.getByRole("button",{name:"Kütüphaneyi yenile",exact:true}).click();
 await expect(page.getByRole("alert").filter({hasText:"İşleminiz kaydedildi"})).toHaveCount(0);expect(writes).toBe(1);
});

test("profile sections are keyboard reachable and the top save control saves the current form",async({page})=>{
 await setup(page);let writes=0;
 await page.route("**/api/candidate/profile",route=>{
  if(route.request().method()==="GET")return route.fulfill({json:profile});
  writes++;return route.fulfill({json:{...profile,...route.request().postDataJSON(),version:2,updated_at:"2026-12-01T11:00:00Z"}});
 });
 await page.goto("/aday/profil");
 const quick=page.getByRole("button",{name:"Değişiklikleri kaydet",exact:true});
 await expect(quick).toBeDisabled();
 await page.getByLabel("Mesleki başlık",{exact:true}).fill("Backend Geliştirici");
 await expect(quick).toBeEnabled();await quick.click();
 await expect(page.getByRole("status").filter({hasText:"Profiliniz kaydedildi"})).toBeVisible();
 expect(writes).toBe(1);
 const link=page.getByRole("navigation",{name:"Profil bölümleri"}).getByRole("link",{name:"Diller",exact:true});
 await link.focus();await page.keyboard.press("Enter");
 await expect(page).toHaveURL(/#profile-languages-section$/);
 await expect(page.getByRole("heading",{name:"Yabancı Diller",exact:true})).toBeInViewport();
});

test("interview loading failures recover and empty views describe the selected period",async({page})=>{
 await setup(page);let failed=true;
 await page.route("**/api/candidate/interviews?*",route=>route.fulfill(failed?{status:503,json:{detail:"Görüşme listesi alınamadı."}}:{json:{items:[],next_offset:null}}));
 await page.goto("/aday/mulakatlar");
 await expect(page.getByRole("alert").filter({hasText:"Görüşme listesi alınamadı"})).toBeVisible();
 failed=false;await page.getByRole("button",{name:"Yeniden dene",exact:true}).click();
 await expect(page.getByRole("heading",{name:"Yaklaşan görüşmeniz bulunmuyor.",exact:true})).toBeVisible();
 await page.getByRole("combobox",{name:"Görüşmeleri göster",exact:true}).selectOption("past");
 await expect(page.getByText("Tamamlanan veya tarihi geçmiş görüşmeler bu görünümde listelenir.",{exact:true})).toBeVisible();
});

test("notification pagination retries its cursor while preserving already loaded items",async({page})=>{
 await setup(page);let older=0;
 const item={id:20,kind:"message",title:"Yeni mesaj",body:"Başvurunuz hakkında yeni bir mesaj var.",href:"/aday/basvurular/20#mesajlar",created_at:"2026-12-01T10:00:00Z",read_at:null};
 await page.route("**/api/notifications?*",route=>{
  const params=new URL(route.request().url()).searchParams;
  if(params.has("before_id")){older++;return route.fulfill(older===1?{status:503,json:{detail:"Eski bildirimler alınamadı."}}:{json:{items:[{...item,id:19,title:"Önceki mesaj"}],unread_count:2,latest_id:20,next_cursor:null}});}
  return route.fulfill({json:{items:[item],unread_count:2,latest_id:20,next_cursor:20}});
 });
 await page.goto("/aday/bildirimler");
 await page.getByRole("button",{name:"Daha eski bildirimleri yükle",exact:true}).click();
 await expect(page.getByRole("heading",{name:"Yeni mesaj",exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Eski bildirimleri yeniden yükle",exact:true}).click();
 await expect(page.getByRole("heading",{name:"Önceki mesaj",exact:true})).toBeVisible();expect(older).toBe(2);
});

for(const role of ["candidate","recruiter"]){
 test(`${role} screens fit narrow viewports and respect reduced motion`,async({page})=>{
  test.setTimeout(90000);await setup(page,role);await page.emulateMedia({reducedMotion:"reduce"});
  const paths=role==="candidate"?["/aday/profil","/aday/cvler","/aday/mulakatlar","/aday/bildirimler"]:["/ik","/ik/ilanlar","/ik/raporlar","/ik/bildirimler"];
  const errors:string[]=[];page.on("pageerror",error=>errors.push(error.message));
  for(const path of paths){
   await page.goto(path);await expect(page.getByRole("heading",{level:1})).toBeVisible();
   for(const width of [320,390,768,1440]){
    await page.setViewportSize({width,height:900});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${path} at ${width}px`).toBe(true);
   }
   await page.setViewportSize({width:390,height:844});
   await page.screenshot({path:`../work/final-${role}-${path.split("/").at(-1)}-mobile.png`,fullPage:true});
  }
  expect(errors).toEqual([]);
 });
}

test("recruiter stage dialog can be cancelled by keyboard without changing the stage",async({page})=>{
 await setup(page,"recruiter");await page.goto("/ik");
 await page.locator("#stage-20").selectOption("on_eleme");
 const dialog=page.getByRole("dialog",{name:"Aşama değişikliğini kaydedin"});
 await expect(dialog.getByLabel("Değişiklik gerekçesi",{exact:true})).toBeFocused();
 await page.keyboard.press("Escape");await expect(dialog).toHaveCount(0);
 await expect(page.locator("#stage-20")).toHaveValue("basvuru");
});
