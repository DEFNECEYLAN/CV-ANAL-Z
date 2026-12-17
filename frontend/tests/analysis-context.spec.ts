import {test,expect} from "@playwright/test";
import {privateAnalysis} from "./support/flow";

for(const historical of [false,true])test(historical?"stored score remains distinct from the contextual recalculation":"keyword-only analysis explains half contribution",async({page})=>{
 const original=privateAnalysis();const job={...original.job_basis,id:10,title:"Backend Geliştirici",skills:["Python"],status:"published",version:2};
 const result={...original,score:43,skill_score:50,semantic_score:27,matched_skills:["Python"],missing_skills:[],explanation:{...original.explanation,method:"cv-text-match-v3",required_count:1,direct_count:1,inferred_count:0,missing_count:0,skills:[{skill:"Python",status:"direct",support_kind:"mention",credit:0.5,inference_path:[],evidence:{line:2,before:"",match:"Python",after:"",source_skill:"Python"}}],scoring:{...original.explanation.scoring,skill_value:50,text_value:27,skill_contribution:35,text_contribution:8.1,current_score:43,saved_score:historical?78:43,matches_saved_score:!historical,mention_credit:0.5,usage_count:0,mention_count:1}}};
 await page.route("**/api/**",route=>{
  const path=new URL(route.request().url()).pathname.replace("/api","");
  if(path==="/candidate/cvs"&&route.request().method()==="POST")return route.fulfill({status:201,json:{document:{id:7,title:"CV",filename:"cv.txt",byte_size:80}}});
  const data:Record<string,unknown>={"/auth/me":{name:"Aday Kontrolü",email:"context-check@example.com",role:"candidate",token:""},"/notifications/unread-count":{unread_count:0},"/jobs":[job],"/candidate/cvs":{items:[],used_bytes:0,max_files:20,max_bytes:50000000},"/candidate/saved-jobs/ids":{job_ids:[],max_items:100},"/exams":[],"/candidate/cvs/7/analyze":result};
  return route.fulfill(path in data?{json:data[path]}:{status:404,json:{detail:"Kayıt bulunamadı."}});
 });
 await page.goto("/aday");await page.getByRole("button",{name:/Backend Geliştirici/}).click();
 await page.getByLabel("Özgeçmiş (PDF, DOCX, TXT)",{exact:true}).setInputFiles({name:"cv.txt",mimeType:"text/plain",buffer:Buffer.from("SKILLS\nPython\nComputer programming graduate. Career summary.")});
 await page.getByRole("button",{name:"Analiz sonucunu gör",exact:true}).click();await expect(page.getByRole("heading",{name:"Analiziniz hazır",exact:true})).toBeVisible();
 await page.locator("summary").filter({hasText:/^Analizin dayanakları ve ayrıntılar$/}).click();
 const report=page.getByRole("region",{name:"CV analizinin gerekçeleri",exact:true});
 await expect(report.getByText("Yalnızca beceri beyanı · yarım beceri katkısı",{exact:true})).toBeVisible();
 await expect(report.getByText(/0 eşleşmede kullanım anlatımı · 1 eşleşmede yalnızca beceri beyanı/)).toBeVisible();
 if(historical)await expect(report.getByRole("note")).toContainText("Kayıtlı puan 78");
 else await expect(report.getByRole("note")).toHaveCount(0);
 await report.getByText("Yöntem ve sınırlar",{exact:true}).click();await expect(report.getByText(/kullanım anlatımı bulunan eşleşme 1, yalnızca beceri beyanı 0,5/)).toBeVisible();
});
