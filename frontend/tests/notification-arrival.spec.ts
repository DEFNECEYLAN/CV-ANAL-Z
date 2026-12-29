import {test,expect,type Page} from "@playwright/test";
import {dataFor} from "./support/mobile-fixtures";

const date="2026-12-01T10:00:00Z";
const notification=(id:number,unread=false)=>({id,kind:"message",title:`Bildirim ${id}`,body:"Başvurunuz hakkında güncel bilgiyi inceleyebilirsiniz.",created_at:date,read_at:unread?null:date,href:"/aday/basvurular/20#mesajlar"});
const rows=()=>Array.from({length:18},(_,index)=>notification(100-index,index===4));

async function fixture(page:Page,role="candidate",options:{allRead?:boolean;empty?:boolean;older?:boolean;delay?:Promise<void>;failOlder?:boolean;single?:boolean}={}){
 const data=dataFor(role);let reads=0,olderReads=0,writes=0;
 await page.route("**/api/**",async route=>{
  const url=new URL(route.request().url()),path=url.pathname.replace(/^\/api/,"");
  if(route.request().method()!=="GET")writes++;
  if(path==="/notifications"){
   reads++;
   if(url.searchParams.has("before_id")){
    olderReads++;
    if(options.failOlder&&olderReads===1)return route.fulfill({status:503,json:{detail:"Geçici bağlantı hatası"}});
    expect(url.searchParams.get("before_id")).toBe("81");
    return route.fulfill({json:{items:[notification(80,true),notification(79)],unread_count:1,latest_id:100,next_cursor:null}});
   }
   if(options.delay)await options.delay;
   const items=options.single?[notification(100,true)]:options.empty?[]:options.older?Array.from({length:20},(_,i)=>notification(100-i)):rows().map(item=>({...item,...(options.allRead?{read_at:date}:{})}));
   return route.fulfill({json:{items,unread_count:options.empty||options.allRead?0:1,latest_id:items.length?100:0,next_cursor:options.older?81:null}});
  }
  return route.fulfill({json:(data as Record<string,unknown>)[path]??{}});
 });
 return {reads:()=>reads,olderReads:()=>olderReads,writes:()=>writes};
}

for(const role of ["candidate","recruiter"]){
 test(`${role} notification entry starts at the page heading on desktop and mobile without reading messages`,async({page})=>{
  const counters=await fixture(page,role);
  const prefix=role==="candidate"?"/aday":"/ik";
  for(const width of [1440,390]){
   await page.setViewportSize({width,height:800});
   await page.goto(role==="candidate"?"/aday/profil":"/ik/ilanlar");
   await expect(page.getByRole("heading",{level:1})).toBeVisible();
   await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
   await page.locator(".notification-badge").evaluate((element:HTMLAnchorElement)=>element.click());
   await expect(page).toHaveURL(new RegExp(prefix+"/bildirimler$"));
   const unread=page.locator('[data-notification-id="96"]');
   await expect(unread).not.toBeFocused();
   await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBeLessThan(2);
   await expect(page.getByRole("heading",{name:"Bildirim merkezi",exact:true})).toBeInViewport();
   await expect(unread).toHaveAttribute("data-read","false");
   await expect(page.getByLabel("Okunma durumu",{exact:true})).toHaveValue("all");
   expect(counters.writes()).toBe(0);
  }
 });
}

test("older notifications load only on request while retaining newest-first history",async({page})=>{
 const counters=await fixture(page,"candidate",{older:true});await page.goto("/aday/bildirimler");
 await expect(page.locator(".notification-list article")).toHaveCount(20);
 expect(counters.olderReads()).toBe(0);await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBeLessThan(2);
 await page.getByRole("button",{name:"Daha eski bildirimleri yükle",exact:true}).click();
 await expect(page.locator(".notification-list article")).toHaveCount(22);
 await expect(page.locator(".notification-list article").first()).toHaveAttribute("data-notification-id","100");
 expect(counters.reads()).toBe(2);expect(counters.olderReads()).toBe(1);expect(counters.writes()).toBe(0);
});

for(const empty of [false,true]){
 test(`${empty?"empty":"all-read"} inbox stays at the normal page start`,async({page})=>{
  const counters=await fixture(page,"candidate",{allRead:true,empty});await page.goto("/aday/bildirimler");
  await expect(page.locator(".notification-result-count")).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBeLessThan(2);
  expect(counters.olderReads()).toBe(0);expect(counters.writes()).toBe(0);
 });
}

test("manual refresh does not pull the reader back to an unread card",async({page})=>{
 const counters=await fixture(page);await page.goto("/aday/bildirimler");
 await expect(page.locator('[data-notification-id="96"]')).toBeVisible();
 await page.mouse.wheel(0,100000);await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBeGreaterThan(1500);
 const position=await page.evaluate(()=>window.scrollY);
 await page.getByRole("button",{name:"Listeyi yenile",exact:true}).evaluate((element:HTMLButtonElement)=>element.click());
 await expect.poll(counters.reads).toBe(2);await expect(page.locator(".workspace-update-status")).toHaveCount(0);
 expect(await page.evaluate(()=>window.scrollY)).toBeGreaterThan(position-100);expect(counters.writes()).toBe(0);
});

test("delayed notification loading keeps the page at the top",async({page})=>{
 let release!:()=>void;const delay=new Promise<void>(resolve=>{release=resolve;});
 await fixture(page,"candidate",{delay});await page.goto("/aday/bildirimler");
 await expect(page.locator(".notification-center")).toBeVisible();
 await page.evaluate(()=>window.dispatchEvent(new WheelEvent("wheel",{deltaY:300})));
 release();await expect(page.locator(".notification-list article")).toHaveCount(18);
 await expect(page.locator('[data-notification-id="96"]')).not.toBeFocused();
 await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBeLessThan(2);
});

test("older-page failure retains the loaded inbox and offers a working retry",async({page})=>{
 const counters=await fixture(page,"candidate",{older:true,failOlder:true});await page.goto("/aday/bildirimler");
 await expect(page.locator(".notification-list article")).toHaveCount(20);
 await page.getByRole("button",{name:"Daha eski bildirimleri yükle",exact:true}).click();
 await page.getByRole("button",{name:"Eski bildirimleri yeniden yükle",exact:true}).click();
 await expect(page.locator(".notification-list article")).toHaveCount(22);
 expect(counters.olderReads()).toBe(2);expect(counters.writes()).toBe(0);
});

for(const role of ["candidate","recruiter"]){
 test(`${role} opens a short inbox at its heading even when it contains an unread notification`,async({page})=>{
  const counters=await fixture(page,role,{single:true});
  for(const width of [1440,390]){
   await page.setViewportSize({width,height:1000});await page.goto(role==="candidate"?"/aday/bildirimler":"/ik/bildirimler");
   const unread=page.locator('[data-notification-id="100"]');await expect(unread).toBeVisible();await expect(unread).not.toBeFocused();
   await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBeLessThan(2);
   await expect(page.getByRole("heading",{name:"Bildirim merkezi",exact:true})).toBeInViewport();
   expect(counters.writes()).toBe(0);
  }
 });
}
