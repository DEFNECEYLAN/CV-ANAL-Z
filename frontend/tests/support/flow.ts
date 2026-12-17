import {expect,type Page} from "@playwright/test";

export async function savedProfileAction(page:Page,name:"Kaydedilen profili önizle"|"Kaydedilen profili yükle"){
  const action=page.getByRole("button",{name,exact:true});
  if(!await action.isVisible())await page.locator("summary").filter({hasText:/^Diğer profil işlemleri$/}).click();
  await action.click();
}

export async function candidateTool(page:Page,name:string){
  const link=page.getByRole("link",{name,exact:true});
  if(!await link.isVisible())await page.getByRole("link",{name:name==="Mülakatlarım"?"Başvurularım":"Profilim",exact:true}).click();
  await link.click();
}
export async function analyzeAndApply(page:Page){
  const analyze=page.getByRole("button",{name:"Analiz sonucunu gör",exact:true});
  if(await analyze.count()){
    const response=page.waitForResponse(r=>/\/api\/candidate\/cvs\/\d+\/analyze$/.test(r.url())&&r.request().method()==="POST");
    await analyze.click();if(!(await response).ok())return;
    await expect(page.getByRole("heading",{name:"Analiziniz hazır",exact:true})).toBeVisible();
  }
  await page.getByRole("button",{name:"Başvuruyu gönder",exact:true}).click();
}
export function privateAnalysis(){return {
  cv_id:7,cv_title:"Başvuru CV",cv_filename:"cv.txt",job_id:10,
  job_basis:{id:10,title:"Backend Geliştirici",department:"Mühendislik",level:"Mid",location:"İstanbul",description:"Python ve SQL ile kurumsal servisler geliştirin.",skills:["Python","SQL"],status:"published",version:2,source:"analysis",captured_at:"2026-12-01T10:00:00Z"},
  score:85,skill_score:80,semantic_score:90,summary:"Analiz tamamlandı.",matched_skills:["Python"],missing_skills:["SQL"],extra_skills:[],
  explanation:{scoring:{matches_saved_score:true,saved_score:85,current_score:85,skill_weight:70,text_weight:30,skill_value:80,text_value:90,skill_contribution:56,text_contribution:27},direct_count:1,inferred_count:0,missing_count:1,required_count:2,skills:[]},
};}
