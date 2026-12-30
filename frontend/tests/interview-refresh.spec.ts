import {test,expect,type Page} from "@playwright/test";
import {dataFor,interview} from "./support/mobile-fixtures";

async function fixture(page:Page){
 let items:typeof interview[]=[],reads=0,fail=false;
 const data:Record<string,unknown>=dataFor("candidate");
 await page.route("**/api/**",route=>{
  const path=new URL(route.request().url()).pathname.replace(/^\/api/,"");
  if(path==="/applications/20/messages")return route.fulfill({json:{items:[],receipts:[],can_send:true,older_cursor:null,latest_id:0}});
  if(path==="/applications/20/interviews"||path==="/candidate/interviews"){
   reads++;return route.fulfill(fail?{status:503,json:{detail:"Geçici bağlantı sorunu"}}:{json:{items,next_cursor:null}});
  }
  return route.fulfill({json:data[path]??{}});
 });
 const meeting={...interview,id:51,application_id:20,title:"Yeni teknik görüşme",starts_at:"2030-01-15T10:00:00Z",ends_at:"2030-01-15T11:00:00Z",status:"scheduled",version:1};
 return {meeting,set:(value:typeof interview[])=>{items=value;},fail:()=>{fail=true;},reads:()=>reads};
}

test("an already open candidate page receives a new interview without reloading",async({page})=>{
 await page.clock.install();const state=await fixture(page);await page.goto("/aday/basvurular/20");
 const panel=page.getByRole("region",{name:"Mülakat takvimi",exact:true});await expect(panel.getByText("Henüz görüşme planlanmadı.")).toBeVisible();
 state.set([state.meeting]);await page.clock.fastForward(8001);
 await expect(panel.getByRole("heading",{name:"Yeni teknik görüşme",exact:true})).toBeVisible();
 state.fail();await page.clock.fastForward(8001);await expect.poll(state.reads).toBeGreaterThanOrEqual(3);
 await expect(panel.getByRole("heading",{name:"Yeni teknik görüşme",exact:true})).toBeVisible();await expect(panel.getByRole("alert")).toHaveCount(0);
});

test("returning to the tab refreshes interviews but never discards an attendance draft",async({page})=>{
 const state=await fixture(page);state.set([state.meeting]);await page.goto("/aday/basvurular/20");
 const panel=page.getByRole("region",{name:"Mülakat takvimi",exact:true});await expect(panel.getByRole("heading",{name:"Yeni teknik görüşme",exact:true})).toBeVisible();
 await panel.getByRole("button",{name:"Başka saat talep et",exact:true}).click();
 const form=panel.getByRole("form",{name:"Başka saat talebi",exact:true});await form.getByLabel("Talep açıklaması · İK ekibiyle paylaşılır",{exact:true}).fill("Salı günü öğleden sonra görüşebilir miyiz?");
 state.set([{...state.meeting,title:"Güncel teknik görüşme",version:2}]);const before=state.reads();await page.evaluate(()=>window.dispatchEvent(new Event("focus")));
 await expect(form.getByRole("textbox").first()).toHaveValue("Salı günü öğleden sonra görüşebilir miyiz?");expect(state.reads()).toBe(before);
 await form.getByRole("button",{name:"Vazgeç",exact:true}).click();await page.evaluate(()=>window.dispatchEvent(new Event("focus")));
 await expect(panel.getByRole("heading",{name:"Güncel teknik görüşme",exact:true})).toBeVisible();
});

test("hidden candidate tabs do not poll and refresh when visible again",async({page})=>{
 await page.clock.install();const state=await fixture(page);await page.goto("/aday/basvurular/20");await expect(page.locator(".interview-empty")).toBeVisible();
 await page.evaluate(()=>{Object.defineProperty(document,"visibilityState",{configurable:true,value:"hidden"});document.dispatchEvent(new Event("visibilitychange"));});
 const before=state.reads();state.set([state.meeting]);await page.clock.fastForward(16001);expect(state.reads()).toBe(before);
 await page.evaluate(()=>{Object.defineProperty(document,"visibilityState",{configurable:true,value:"visible"});document.dispatchEvent(new Event("visibilitychange"));});
 await expect(page.getByRole("heading",{name:"Yeni teknik görüşme",exact:true})).toBeVisible();
});

test("the candidate summary also receives a newly scheduled interview without reload",async({page})=>{
 await page.clock.install();const state=await fixture(page);await page.goto("/aday/ozet");
 await expect(page.getByRole("heading",{name:"Sıradaki görüşme",exact:true})).toHaveCount(0);
 state.set([state.meeting]);await page.clock.fastForward(8001);
 await expect(page.getByRole("heading",{name:"Sıradaki görüşme",exact:true})).toBeVisible();
 await expect(page.getByText("Yeni teknik görüşme",{exact:false})).toBeVisible();
});
