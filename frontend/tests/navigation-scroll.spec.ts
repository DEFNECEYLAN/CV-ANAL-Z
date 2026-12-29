import {test,expect,type Page,type Locator} from "@playwright/test";
import {dataFor,job,application,profile} from "./support/mobile-fixtures";

async function fixture(page:Page,role="candidate"){
  const data:Record<string,unknown>={...dataFor(role),
    "/jobs":Array.from({length:12},(_,i)=>({...job,id:10+i,title:`Pozisyon ${i+1}`})),
    "/applications":Array.from({length:24},(_,i)=>({...application,id:20+i,full_name:`Defne Ceylan ${i+1}`})),
    "/candidate/profile":{...profile,projects:Array.from({length:5},(_,i)=>({...profile.projects[0],id:`p${i}`}))},
  };
  await page.route("**/api/**",async route=>{
    const path=new URL(route.request().url()).pathname.replace(/^\/api/,"");
    if(path==="/candidate/profile"||path==="/applications/20")await new Promise(resolve=>setTimeout(resolve,200));
    return route.fulfill({json:data[path]??{}});
  });
}
async function bottom(page:Page){
  await page.evaluate(()=>window.scrollTo({top:document.documentElement.scrollHeight,behavior:"instant"}));
  await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBeGreaterThan(300);
}
async function atTop(page:Page){await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBeLessThan(2);}
async function sectionDistance(page:Page){return page.locator("#mulakatlar h2").first().evaluate(element=>{
 const pinned=Array.from(document.querySelectorAll(".candidate-header,.recruiter-header")).filter(header=>["fixed","sticky"].includes(getComputedStyle(header).position));
 return Math.abs(element.getBoundingClientRect().top-Math.max(0,...pinned.map(header=>header.getBoundingClientRect().bottom))-24);
});}
// Invoke the real Link handler without Playwright scrolling the source link into view first.
async function follow(link:Locator){await link.evaluate((element:HTMLAnchorElement)=>element.click());}

test("candidate pages and delayed profile previews open at the top on desktop and mobile",async({page})=>{
  await fixture(page);
  for(const width of [1440,390]){
    await page.setViewportSize({width,height:800});
    await page.goto("/aday/profil");
    await expect(page.getByRole("button",{name:"Değişiklikleri kaydet",exact:true})).toBeVisible();
    await bottom(page);
    await page.locator(".workspace-account-menu").evaluate((element:HTMLDetailsElement)=>element.open=true);
    await follow(page.getByRole("link",{name:"Profilimi önizle",exact:true}));
    await expect(page.getByRole("heading",{name:"Profil önizlemem",exact:true})).toBeVisible();
    await expect(page.getByRole("region",{name:"Kaydedilen aday profili"})).toBeVisible();
    await atTop(page);
    await bottom(page);
    await follow(page.getByRole("link",{name:"Pozisyonlar",exact:true}));
    await expect(page.locator(".position-card")).toHaveCount(12);await atTop(page);
    await bottom(page);
    await page.locator(".position-card-open").last().click();
    await expect(page.locator(".positions-application-form")).toBeVisible();await atTop(page);
    await bottom(page);
    await page.getByRole("button",{name:"Pozisyonlara dön",exact:false}).evaluate((element:HTMLButtonElement)=>element.click());
    await expect(page.locator(".position-card")).toHaveCount(12);await atTop(page);
  }
});

test("recruiter details open at the top and the return link restores the list position",async({page})=>{
  await fixture(page,"recruiter");
  await page.goto("/ik?view=board");
  await expect(page.locator(".recruiter-progress-card")).toHaveCount(24);
  await bottom(page);
  const saved=await page.evaluate(()=>window.scrollY);
  await follow(page.locator('a[href="/ik/aday/20"]').first());
  await expect(page.getByRole("heading",{name:application.full_name,exact:true})).toBeVisible();await atTop(page);
  await bottom(page);
  await follow(page.getByRole("link",{name:"Panele dön",exact:true}));
  await expect(page.locator(".recruiter-progress-card")).toHaveCount(24);
  await expect.poll(async()=>Math.abs(await page.evaluate(()=>window.scrollY)-saved)).toBeLessThan(5);
  await follow(page.getByRole("link",{name:"İlanlar",exact:true}));
  await expect(page.getByRole("heading",{level:1})).toBeVisible();await atTop(page);
});

test("section links reach the requested interview and back navigation opens the previous page at the top",async({page})=>{
  await fixture(page);
  await page.goto("/aday/profil");
  await expect(page.getByRole("button",{name:"Değişiklikleri kaydet",exact:true})).toBeVisible();
  await bottom(page);
  await follow(page.getByRole("link",{name:"Pozisyonlar",exact:true}));
  await expect(page.locator(".position-card")).toHaveCount(12);await atTop(page);
  await page.goBack();
  await expect(page.getByRole("button",{name:"Değişiklikleri kaydet",exact:true})).toBeVisible();
  await atTop(page);
  await page.goto("/aday/basvurular/20#mulakatlar");
  await expect(page.locator("#mulakatlar")).toBeVisible();
  await expect.poll(()=>sectionDistance(page)).toBeLessThan(60);
});

test("section alignment stops when the user starts scrolling",async({page})=>{
  await fixture(page);
  await page.goto("/aday/basvurular/20#mulakatlar");
  await expect(page.getByRole("heading",{name:"Backend ve Kurumsal Entegrasyonlar Teknik Görüşmesi",exact:true})).toBeVisible();
  await expect.poll(()=>sectionDistance(page)).toBeLessThan(60);
  await page.mouse.wheel(0,-100000);await atTop(page);
  await page.evaluate(async()=>{
    const note=document.createElement("p");note.textContent="Sonradan yüklenen içerik";
    document.getElementById("workspace-main")?.prepend(note);
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  });
  await atTop(page);
});
