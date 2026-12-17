import {savedProfileAction} from "./support/flow";
import {test,expect} from "@playwright/test";
import type {CandidateProfile,ProfileData} from "../src/lib/types";

test("candidate edits, persists, previews and removes language levels without changing sharing",async({page})=>{
  let stored:CandidateProfile={candidate_name:"Dil Profili Adayı",headline:"Geliştirici",location:"İstanbul",summary:"Mesleki profilim.",github_url:"",portfolio_url:"",share_with_recruiters:false,projects:[],certificates:[],languages:[],version:1,updated_at:"2026-11-18T10:00:00Z"};
  let legacy=true,puts=0;
  await page.route("**/api/**",async route=>{
    const path=new URL(route.request().url()).pathname.replace("/api","");
    if(path==="/auth/me")return route.fulfill({json:{role:"candidate",name:stored.candidate_name,email:"language-check@example.com",token:""}});
    if(path==="/notifications/unread-count")return route.fulfill({json:{unread_count:0,latest_id:0}});
    if(path==="/candidate/profile"){
      if(route.request().method()==="PUT"){
        const body=route.request().postDataJSON() as ProfileData&{expected_version:number};
        expect(body.expected_version).toBe(stored.version);expect(body.share_with_recruiters).toBe(false);
        puts++;legacy=false;stored={...stored,...body,version:stored.version+1,updated_at:"2026-11-18T11:00:00Z"};
      }
      const response={...stored} as Partial<CandidateProfile>;if(legacy)delete response.languages;
      return route.fulfill({json:response});
    }
    return route.fulfill({status:404,json:{detail:"Beklenmeyen kontrol isteği"}});
  });
  const errors:string[]=[];page.on("pageerror",error=>errors.push(error.message));
  await page.goto("/aday/profil");
  const form=page.getByRole("form",{name:"Aday profili düzenleme",exact:true});
  const editor=page.getByRole("region",{name:"Dil düzenleyici",exact:true});
  await expect(editor.getByText("Henüz dil eklemediniz.",{exact:false})).toBeVisible();
  await editor.getByRole("button",{name:"Yeni dil ekle +",exact:true}).click();
  const first=editor.getByRole("article",{name:"Dil 1",exact:true});
  await first.getByLabel("Dil adı",{exact:true}).fill("İngilizce");
  await form.getByRole("button",{name:/Profili kaydet/}).click();expect(puts).toBe(0);
  await first.getByLabel("Dil seviyesi",{exact:true}).selectOption("B2");
  await editor.getByRole("button",{name:"Yeni dil ekle +",exact:true}).click();
  const second=editor.getByRole("article",{name:"Dil 2",exact:true});
  await second.getByLabel("Dil adı",{exact:true}).fill("Almanca");await second.getByLabel("Dil seviyesi",{exact:true}).selectOption("A2");
  await form.getByRole("button",{name:/Profili kaydet/}).click();await expect(page.getByRole("status").filter({hasText:"Profiliniz kaydedildi."})).toBeVisible();
  expect(stored.languages.map(item=>[item.name,item.level])).toEqual([["İngilizce","B2"],["Almanca","A2"]]);
  await page.reload();await expect(editor.getByRole("article",{name:"Dil 1",exact:true}).getByLabel("Dil adı",{exact:true})).toHaveValue("İngilizce");
  await editor.getByRole("article",{name:"Dil 1",exact:true}).getByLabel("Dil seviyesi",{exact:true}).selectOption("C1");
  await savedProfileAction(page,"Kaydedilen profili önizle");
  const preview=page.getByRole("region",{name:"Kaydedilen aday profili",exact:true});
  await expect(preview.getByText("İngilizce",{exact:true})).toBeVisible();await expect(preview.getByText("B2 · Orta üstü",{exact:true})).toBeVisible();await expect(preview.getByText("C1 · İleri",{exact:true})).toHaveCount(0);
  await preview.screenshot({path:"../work/profile-languages-preview.png"});
  await page.getByRole("button",{name:"Düzenlemeye dön",exact:true}).click();
  await editor.getByRole("article",{name:"Dil 1",exact:true}).getByRole("button",{name:"Dili kaldır",exact:true}).click();
  await form.getByRole("button",{name:/Profili kaydet/}).click();await expect(page.getByRole("status").filter({hasText:"Profiliniz kaydedildi."})).toBeVisible();
  expect(stored.languages.map(item=>item.name)).toEqual(["Almanca"]);expect(stored.share_with_recruiters).toBe(false);
  for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
  await page.setViewportSize({width:390,height:900});await editor.screenshot({path:"../work/profile-languages-editor-mobile.png"});expect(errors).toEqual([]);
});
