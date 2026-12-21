import {test,expect,type Page} from "@playwright/test";
import {privateAnalysis} from "./support/flow";

const profile={candidate_name:"Defne Ceylan",headline:"Backend Geliştirici",location:"İstanbul",summary:"Kurumsal uygulama geliştirme deneyimi.",github_url:"",portfolio_url:"",share_with_recruiters:false,projects:[],certificates:[],languages:[],version:1,updated_at:null};
const job={id:10,title:"Backend Geliştirici",description:"Python ve SQL ile kurumsal servis geliştirme.",department:"Mühendislik",level:"Junior",location:"İstanbul",skills:["Python","SQL"],status:"published",version:2};
const application={id:20,job_id:10,job_title:job.title,full_name:"Defne Ceylan",email:"defne-review@example.com",stage:"basvuru",created_at:"2026-12-01T10:00:00Z",score:78,job_status:"published",exam_id:null,exam_score:null,exam_status:null};
async function setup(page:Page,role="candidate"){
 await page.route("**/api/**",route=>{
  const path=new URL(route.request().url()).pathname.replace("/api","");
  const data:Record<string,unknown>={
   "/auth/me":{name:profile.candidate_name,email:application.email,role,token:""},"/notifications/unread-count":{unread_count:0},
   "/candidate/profile":profile,"/candidate/cvs":{items:[],used_bytes:0,max_files:20,max_bytes:50000000},
   "/candidate/interviews":{items:[],next_offset:null},"/candidate/applications":{items:[],next_cursor:null},
   "/candidate/saved-jobs/ids":{job_ids:[],max_items:100},"/exams":[],"/jobs":[job],
   "/notifications":{items:[],unread_count:0,latest_id:0,next_cursor:null},
   "/applications":[application,{...application,id:21,full_name:"Deniz Aday",email:"deniz-review@example.com"}],
   "/stats":{jobs:1,applications:2,average_score:78,advanced:0},
  };
  return route.fulfill(path in data?{json:data[path]}:{status:404,json:{detail:"Kontrol kaydı bulunamadı."}});
 });
}

test("empty summary has one main starting action and keeps preparation behind a disclosure",async({page})=>{
 await setup(page);await page.setViewportSize({width:390,height:844});await page.goto("/aday/ozet");
 await expect(page.getByText("Şu anda yaklaşan görüşmeniz yok. Başvuru durumlarınızı aşağıdan takip edebilirsiniz.",{exact:true})).toBeVisible();
 await expect(page.locator(".summary-focus")).toHaveCount(0);
 await expect(page.locator(".summary-secondary")).not.toHaveAttribute("open","");
 const action=page.getByRole("link",{name:"Pozisyonları incele",exact:false});
 await expect(action).toBeInViewport();await expect(page.locator(".candidate-summary .portal-button:visible")).toHaveCount(1);
 await expect(page.getByRole("list",{name:"Başvurunuz için üç adım"})).toBeVisible();
 await page.screenshot({path:"../work/simplified-summary-mobile.png",fullPage:true});
 await page.locator(".summary-secondary>summary").click();await expect(page.getByText("2 / 3 hazırlık adımı tamam",{exact:true})).toBeVisible();
});

test("position, CV and private result keep one primary action per stage and evidence remains accessible",async({page})=>{
 await setup(page);let applications=0;
 await page.route("**/api/candidate/cvs",route=>route.request().method()==="GET"?route.fulfill({json:{items:[],used_bytes:0,max_files:20,max_bytes:50000000}}):route.fulfill({json:{document:{id:7,title:"CV",filename:"cv.txt",byte_size:120,created_at:"2026-12-01T10:00:00Z"}}}));
 await page.route("**/api/candidate/cvs/7/analyze",route=>route.fulfill({json:privateAnalysis()}));
 await page.route("**/api/applications",route=>{applications++;return route.fulfill({json:{id:99}});});
 await page.goto("/aday");await page.getByRole("button",{name:/Backend Geliştirici/}).click();
 await page.getByLabel("Özgeçmiş (PDF, DOCX, TXT)",{exact:true}).setInputFiles({name:"cv.txt",mimeType:"text/plain",buffer:Buffer.from("Python SQL")});
 await expect(page.locator(".candidate-positions .flow-primary:visible")).toHaveCount(1);
 await page.getByRole("button",{name:"Analiz sonucunu gör",exact:true}).click();
 await expect(page.getByRole("heading",{name:"Analiziniz hazır",exact:true})).toBeVisible();
 await expect(page.locator(".candidate-positions .flow-primary:visible")).toHaveCount(1);expect(applications).toBe(0);
 await expect(page.getByRole("heading",{name:"Sonucunuzu nasıl kullanabilirsiniz?",exact:true})).not.toBeVisible();
 await page.locator("summary").filter({hasText:/^Analizin dayanakları ve ayrıntılar$/}).click();
 await expect(page.getByRole("heading",{name:"Sonucunuzu nasıl kullanabilirsiniz?",exact:true})).toBeVisible();
 for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
 await page.screenshot({path:"../work/simplified-analysis-desktop.png",fullPage:true});
});

test("application cards emphasize the stage and keep detailed scores in the detail screen",async({page})=>{
 await setup(page);await page.route("**/api/candidate/applications?*",route=>route.fulfill({json:{items:[application],next_cursor:null}}));
 await page.goto("/aday/basvurular");const card=page.locator(".candidate-application-list>article");
 await expect(card).toContainText("Başvuru alındı");await expect(card).toContainText("Sonraki adım");
 await expect(card.locator(".application-saved-score")).toHaveCount(0);
 await expect(card.getByRole("link",{name:/Başvuru ve analiz ayrıntıları/})).toHaveAttribute("href","/aday/basvurular/20");
});

test("recruiter comparison controls appear after selection and the job filter comes first",async({page})=>{
 await setup(page,"recruiter");await page.goto("/ik");
 await expect(page.locator(".recruiter-filters select").first()).toHaveAttribute("id","recruiter-job");
 await expect(page.getByRole("region",{name:"Karşılaştırma seçimi",exact:true})).toHaveCount(0);
 await page.getByRole("checkbox",{name:/Defne Ceylan/}).check();
 await expect(page.getByRole("region",{name:"Karşılaştırma seçimi",exact:true})).toBeVisible();
 await expect(page.getByRole("button",{name:"Seçilenleri karşılaştır",exact:true})).toBeDisabled();
 await page.getByRole("checkbox",{name:/Deniz Aday/}).check();
 await expect(page.getByRole("link",{name:/Seçilenleri karşılaştır/})).toHaveAttribute("href","/ik/karsilastir?adaylar=20,21");
 await page.getByRole("button",{name:"Seçimi temizle",exact:true}).click();
 await expect(page.getByRole("region",{name:"Karşılaştırma seçimi",exact:true})).toHaveCount(0);
});
