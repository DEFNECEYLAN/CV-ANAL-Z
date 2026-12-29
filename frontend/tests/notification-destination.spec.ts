import {test,expect,type Page} from "@playwright/test";
import {dataFor} from "./support/mobile-fixtures";

async function fixture(page:Page,role:string,hash:string){
 const prefix=role==="candidate"?"/aday/basvurular":"/ik/aday";
 const href=`${prefix}/20#${hash}`;
 const date="2026-12-01T10:00:00Z";
 await page.route("**/api/**",route=>{
  const path=new URL(route.request().url()).pathname.replace(/^\/api/,"");
  if(path==="/notifications/1/read")return route.fulfill({json:{id:1,read_at:date,unread_count:0,latest_id:1}});
  if(path==="/notifications")return route.fulfill({json:{items:[{id:1,title:"Yeni gelişme",kind:hash==="mulakatlar"?"interview":"message",body:"İlgili bölümün tamamını inceleyin.",created_at:date,read_at:null,href}],unread_count:1,latest_id:1,next_cursor:null}});
  return route.fulfill({json:(dataFor(role) as Record<string,unknown>)[path]??{}});
 });
 return href;
}
const heading=(page:Page,id:string)=>page.locator(`#${id}`).locator("h1,h2,h3,summary").first();
async function aligned(page:Page,id:string){
 await expect(heading(page,id)).toBeVisible();
 await expect.poll(()=>heading(page,id).evaluate(element=>{
  const pinned=Array.from(document.querySelectorAll(".candidate-header,.recruiter-header")).filter(header=>["fixed","sticky"].includes(getComputedStyle(header).position));
  const visibleBottom=Math.max(0,...pinned.map(header=>header.getBoundingClientRect().bottom));
  return Math.abs(element.getBoundingClientRect().top-visibleBottom-24);
 })).toBeLessThan(4);
}

for(const role of ["candidate","recruiter"]){
 test(`${role} related-notification link aligns the message heading on desktop and mobile`,async({page})=>{
  const href=await fixture(page,role,"mesajlar");
  for(const width of [1440,390]){
   await page.setViewportSize({width,height:900});await page.goto(role==="candidate"?"/aday/bildirimler":"/ik/bildirimler");
   await page.getByRole("link",{name:"İlgili kaydı aç ↗",exact:true}).click();
   await expect(page).toHaveURL(new RegExp(href+"$"));await aligned(page,"mesajlar");
   await expect(page.getByRole("region",{name:"Başvuru mesajları",exact:true})).toBeVisible();
  }
 });
}

test("a short last section can reach the top even with a tall desktop viewport",async({page})=>{
 await fixture(page,"candidate","geri-cekme");await page.setViewportSize({width:1440,height:1200});
 await page.goto("/aday/basvurular/20#geri-cekme");await aligned(page,"geri-cekme");
 await expect(page.locator('[data-section-scroll-space]')).toHaveCount(1);
 expect(await page.locator('[data-section-scroll-space]').evaluate(element=>element.getBoundingClientRect().height)).toBeGreaterThan(0);
});

test("a recruiter assessment heading aligns after its panel is revealed",async({page})=>{
 await fixture(page,"recruiter","degerlendirme");await page.setViewportSize({width:1440,height:1200});
 await page.goto("/ik/aday/20#degerlendirme");await aligned(page,"degerlendirme");
 await expect(page.locator("#degerlendirme")).toHaveAttribute("open","");
 await expect(page.locator("#degerlendirme summary")).toHaveText("Mesleki değerlendirme ve sınav");
 await expect(page.locator("#degerlendirme summary")).not.toHaveAttribute("tabindex","-1");
});

test("late content above the target keeps the heading aligned without fighting user scrolling",async({page})=>{
 await fixture(page,"candidate","geri-cekme");await page.goto("/aday/basvurular/20#geri-cekme");await aligned(page,"geri-cekme");
 // A slow section can resolve after the previous five-second alignment window.
 await page.waitForTimeout(5200);
 await page.evaluate(()=>{const block=document.createElement("div");block.style.height="500px";document.getElementById("mesajlar")?.append(block);});
 await aligned(page,"geri-cekme");
 await page.mouse.wheel(0,-100000);await expect.poll(()=>page.evaluate(()=>scrollY)).toBeLessThan(2);
 await page.evaluate(()=>{const block=document.createElement("div");block.style.height="200px";document.getElementById("mesajlar")?.append(block);});
 await expect.poll(()=>page.evaluate(()=>scrollY)).toBeLessThan(2);
});

test("leaving a section link removes temporary alignment space and opens the next page at the top",async({page})=>{
 await fixture(page,"candidate","geri-cekme");await page.goto("/aday/basvurular/20#geri-cekme");await aligned(page,"geri-cekme");
 await page.getByRole("link",{name:"Profilim",exact:true}).evaluate((element:HTMLAnchorElement)=>element.click());
 await expect(page).toHaveURL(/\/aday\/profil$/);await expect(page.locator('[data-section-scroll-space]')).toHaveCount(0);
 await expect.poll(()=>page.evaluate(()=>scrollY)).toBeLessThan(2);
});

test("clicking the same section again realigns its heading after manual scrolling",async({page})=>{
 await fixture(page,"candidate","mesajlar");await page.goto("/aday/basvurular/20#mesajlar");await aligned(page,"mesajlar");
 await page.mouse.wheel(0,-100000);await expect.poll(()=>page.evaluate(()=>scrollY)).toBeLessThan(2);
 await page.locator('.application-section-links a[href="#mesajlar"]').click();
 await aligned(page,"mesajlar");
});
