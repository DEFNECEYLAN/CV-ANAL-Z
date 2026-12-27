import {test,expect} from "@playwright/test";

test("workspace reuses verified identity and recent public lists, reload stays fresh",async({page})=>{
  let identity=0,jobs=0,drafts=0;
  await page.route("**/api/**",async route=>{
    const path=new URL(route.request().url()).pathname.replace("/api","");
    if(path.startsWith("/candidate/drafts")){drafts++;return route.fulfill({status:404,json:{detail:"Retired candidate path"}});}
    if(path==="/auth/me"){identity++;return route.fulfill({json:{name:"Navigation Candidate",email:"nav@example.com",role:"candidate",token:""}});}
    if(path==="/jobs"){
      jobs++;await new Promise(resolve=>setTimeout(resolve,150));
      return route.fulfill({json:[{id:10,title:"Backend",description:"Python SQL services",department:"Engineering",level:"Junior",location:"Istanbul",skills:["Python","SQL"],status:"published",version:1}]});
    }
    const data:Record<string,unknown>={
      "/notifications/unread-count":{unread_count:0},"/exams":[],
      "/candidate/profile":{candidate_name:"Navigation Candidate",headline:"",location:"",summary:"",github_url:"",portfolio_url:"",share_with_recruiters:false,projects:[],certificates:[],languages:[],version:1,updated_at:null},
      "/candidate/saved-jobs/ids":{job_ids:[],max_items:100},
      "/candidate/cvs":{items:[{id:7,title:"My CV",filename:"cv.txt",byte_size:100,created_at:"2026-12-01T10:00:00Z"}]},
      "/candidate/drafts/9":{id:9,job_id:10,job_version:1,version:1,cv_id:7,full_name:"Navigation Candidate",cover_letter:""},
    };
    return route.fulfill({json:data[path]??{}});
  });
  await page.goto("/aday?job=10&taslak=9");
  await expect(page.locator(".positions-application-form").getByRole("heading",{name:"Backend",exact:true})).toBeVisible();
  expect(identity).toBe(1);expect(jobs).toBe(1);expect(drafts).toBe(0);
  await page.getByRole("link",{name:"Profilim",exact:true}).click();
  await page.getByRole("link",{name:"CV Analizi",exact:true}).click();
  await expect(page.getByRole("button",{name:/Başvurmadan analiz et/})).toBeVisible();
  expect(identity).toBe(1);expect(jobs).toBe(1);
  await page.reload();await expect(page.getByRole("button",{name:/Başvurmadan analiz et/})).toBeVisible();
  expect(identity).toBe(2);expect(jobs).toBe(2);
});
