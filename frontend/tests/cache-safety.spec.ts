import {test,expect} from "@playwright/test";

test("another tab logging out removes cached candidate data and returns both tabs to login",async({context,page})=>{
  let signedIn=true;
  await context.route("**/api/**",route=>{
    const path=new URL(route.request().url()).pathname.replace("/api","");
    if(path==="/auth/logout"){signedIn=false;return route.fulfill({json:{ok:true}});}
    if(path==="/auth/me")return route.fulfill(signedIn?{json:{name:"Cache Candidate",email:"cache@example.com",role:"candidate",token:""}}:{status:401,json:{detail:"Oturum kapalı"}});
    if(path==="/jobs")return route.fulfill({json:[]});
    if(path==="/candidate/cvs")return route.fulfill({json:{items:[],max_file_bytes:1000}});
    if(path==="/notifications/unread-count")return route.fulfill({json:{unread_count:0}});
    return route.fulfill({json:{available:false}});
  });
  await page.goto("/aday");await expect(page.locator(".candidate-header")).toBeVisible();
  const second=await context.newPage();await second.goto("/aday");
  await expect(second.locator(".candidate-header")).toBeVisible();
  await second.locator(".workspace-account-menu summary").click();
  await second.getByRole("button",{name:"Oturumu kapat",exact:true}).click();
  await expect(second).toHaveURL(/\/giris$/);await expect(page).toHaveURL(/\/giris$/);
  await expect(page.locator(".candidate-header")).toHaveCount(0);
});

test("focus revalidation preserves unsaved profile form fields",async({page})=>{
  let me=0;
  await page.route("**/api/**",route=>{
    const path=new URL(route.request().url()).pathname.replace("/api","");
    if(path==="/auth/me"){me++;return route.fulfill({json:{name:"Cache Candidate",email:"cache@example.com",role:"candidate",token:""}});}
    if(path==="/candidate/profile")return route.fulfill({json:{candidate_name:"Cache Candidate",headline:"",summary:"",location:"",github_url:"",portfolio_url:"",share_with_recruiters:false,projects:[],certificates:[],languages:[],version:0,updated_at:null}});
    return route.fulfill({json:{unread_count:0}});
  });
  await page.goto("/aday/profil");
  const headline=page.getByLabel("Mesleki başlık",{exact:true});
  await headline.fill("Kaydedilmemiş çalışma");
  const before=me;await page.evaluate(()=>window.dispatchEvent(new Event("focus")));
  await expect.poll(()=>me).toBeGreaterThan(before);
  await expect(headline).toHaveValue("Kaydedilmemiş çalışma");
});
