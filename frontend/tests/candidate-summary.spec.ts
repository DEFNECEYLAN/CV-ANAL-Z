import {test,expect,type Page} from "@playwright/test";

async function summaryFixture(page:Page,{empty=false,interviewError=false}={}){
  const mutations:string[]=[];
  await page.route("**/api/**",async route=>{
    const url=new URL(route.request().url());const path=url.pathname.replace("/api","");
    if(route.request().method()!=="GET")mutations.push(path);
    const profile={candidate_name:"Deniz Aday",headline:empty?"":"Backend Geliştirici",summary:empty?"":"Python ve SQL ile servis geliştirme.",location:"İstanbul",github_url:"",portfolio_url:"",share_with_recruiters:false,projects:[],certificates:[],version:empty?0:1,updated_at:null};
    const notices=empty?[]:[{id:9,kind:"stage",title:"Görüşme aşamasına geçtiniz",body:"Backend başvurunuz görüşme aşamasında.",created_at:"2026-11-18T09:00:00Z",read_at:null,href:"/aday/basvurular/41#basvuru-durumu"}];
    const data:Record<string,unknown>={
      "/auth/me":{role:"candidate",name:"Deniz Aday",email:"summary-check@example.com",token:""},
      "/auth/login":{role:"candidate",name:"Deniz Aday",email:"summary-check@example.com",token:""},
      "/notifications/unread-count":{unread_count:empty?0:1,latest_id:9},
      "/notifications":{items:notices,unread_count:empty?0:1,latest_id:9,next_cursor:null},
      "/candidate/profile":profile,
      "/candidate/cvs":{items:empty?[]:[{id:7,title:"Güncel CV"}],used_bytes:100,max_bytes:100000,max_files:20},
      "/candidate/interviews":{items:empty?[]:[{id:6,application_id:41,job_title:"Backend Geliştirici",title:"Teknik görüşme",starts_at:"2099-11-20T10:00:00Z",ends_at:"2099-11-20T11:00:00Z",kind:"online",status:"scheduled",location:"",meeting_url:"",instructions:"",candidate_name:"Deniz Aday",organizer_name:"İK",version:1,updated_at:"2026-11-18T09:00:00Z"}],next_offset:null},
      "/exams":empty?[]:[{id:10,job_title:"Eski değerlendirme",status:"submitted",score:92},{id:11,job_title:"İptal edilmiş değerlendirme",status:"cancelled",score:null},{id:12,job_title:"Backend Geliştirici",status:"started",score:null},{id:13,job_title:"Veri Analisti",status:"ready",score:null}],
      "/candidate/applications":{items:empty?[]:[{id:41,job_id:1,job_title:"Backend Geliştirici",stage:"mulakat",score:85,created_at:"2026-11-17T10:00:00Z",job_status:"published",exam_id:12,exam_status:"started",exam_score:null}],next_cursor:null},
    };
    if(path==="/candidate/interviews"&&interviewError)return route.fulfill({status:503,json:{detail:"Görüşme bilgileri şu anda alınamıyor."}});
    if(path in data)return route.fulfill({json:data[path]});
    return route.fulfill({status:404,json:{detail:"Beklenmeyen kontrol isteği"}});
  });
  return mutations;
}

test("summary shows owner data, active exams and deep links without marking notifications read",async({page})=>{
  const mutations=await summaryFixture(page);await page.goto("/aday/ozet");
  await expect(page.getByRole("heading",{name:"Merhaba, Deniz.",exact:true})).toBeVisible();
  const interview=page.getByRole("region",{name:"Sıradaki görüşme",exact:true});await expect(interview).toContainText("Teknik görüşme");await expect(interview.getByRole("link")).toHaveAttribute("href","/aday/basvurular/41#mulakatlar");
  const exam=page.getByRole("region",{name:"Mesleki değerlendirme",exact:true});await expect(exam).toContainText("2 açık değerlendirme kaydınız var.");await expect(exam.getByRole("link")).toHaveAttribute("href","/sinav/12");await expect(exam).not.toContainText("Eski değerlendirme");
  await page.locator(".summary-secondary>summary").click();const update=page.getByRole("region",{name:"Son bildirimler",exact:true});await expect(update).toContainText("Görüşme aşamasına geçtiniz");await expect(update.getByRole("link",{name:"Görüşme aşamasına geçtiniz",exact:true})).toHaveAttribute("href","/aday/basvurular/41#basvuru-durumu");
  await expect(page.getByText("3 / 3 hazırlık adımı tamam",{exact:true})).toBeVisible();
  await expect(page.locator('.candidate-header a[aria-current="page"]')).toHaveText("Özetim");
  await page.getByRole("button",{name:"Özeti yenile",exact:true}).click();await expect(page.getByText("3 / 3 hazırlık adımı tamam",{exact:true})).toBeVisible();
  expect(mutations).toEqual([]);
  await page.setViewportSize({width:1440,height:1000});await page.screenshot({path:"../work/candidate-summary-desktop.png",fullPage:true});
  for(const width of [320,390,768,1024,1440]){await page.setViewportSize({width,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);if(width===390)await page.screenshot({path:"../work/candidate-summary-mobile.png",fullPage:true});}
});

test("empty summary offers preparation and positions without invented totals",async({page})=>{
  await summaryFixture(page,{empty:true});await page.goto("/aday/ozet");await page.locator(".summary-secondary>summary").click();
  await expect(page.getByText("Planlanmış görüşme yok.",{exact:true})).toBeVisible();await expect(page.getByText("Bekleyen değerlendirme yok.",{exact:true})).toBeVisible();await expect(page.getByRole("heading",{name:"İlk başvurunuzla başlayın.",exact:true})).toBeVisible();await expect(page.getByText("0 / 3 hazırlık adımı tamam",{exact:true})).toBeVisible();
  await expect(page.getByRole("link",{name:"Pozisyonları incele",exact:false})).toHaveAttribute("href","/aday");
});

test("partial service failure does not hide other panels or pretend no interview exists",async({page})=>{
  await summaryFixture(page,{interviewError:true});await page.goto("/aday/ozet");const interview=page.getByRole("region",{name:"Sıradaki görüşme",exact:true});await expect(interview.getByRole("alert")).toContainText("Görüşme bilgileri şu anda alınamıyor.");await expect(interview).not.toContainText("Planlanmış görüşme yok.");await page.locator(".summary-secondary>summary").click();await expect(page.getByText("3 / 3 hazırlık adımı tamam",{exact:true})).toBeVisible();await expect(page.getByRole("region",{name:"Mesleki değerlendirme",exact:true})).toContainText("Backend Geliştirici");
  await page.route("**/api/candidate/interviews?**",route=>route.fulfill({json:{items:[],next_offset:null}}));await interview.getByRole("button",{name:"Yeniden dene",exact:true}).click();await expect(page.getByText("Planlanmış görüşme yok.",{exact:true})).toBeVisible();
});

test("candidate login lands on their summary and unauthenticated summary redirects to login",async({page})=>{
  await summaryFixture(page);await page.goto("/giris");await page.getByLabel("E-posta adresi").fill("summary-check@example.com");await page.getByLabel("Şifre",{exact:true}).fill("Summary-Check-Password!7");await page.getByRole("button",{name:"Giriş yap",exact:true}).click();await expect(page).toHaveURL(/\/aday\/ozet$/);await expect(page.getByRole("heading",{name:/Merhaba/})).toBeVisible();
  await page.goto("/aday/ozet");await page.route("**/api/auth/me",route=>route.fulfill({status:401,json:{detail:"Oturumunuz sona erdi."}}));await page.reload();await expect(page).toHaveURL(/\/giris$/);
});
