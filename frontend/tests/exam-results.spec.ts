import {test,expect} from "@playwright/test";

const questions=[
 {id:1,kind:"mcq",skill:"Python",prompt:"Bir listenin eleman sayısı nasıl bulunur?",points:20,options:["len(kayitlar)","kayitlar.size()","count(kayitlar)"],starter:"",language:""},
 {id:2,kind:"open",skill:"SQL",prompt:"SQL deneyiminizi bir iş örneğiyle anlatın.",points:25,options:[],starter:"",language:""},
];
const paper={id:17,application_id:26,candidate:"Akış Doğrulama",job_title:"Backend Geliştirici",level:"Junior",duration_seconds:480,started_at:null,deadline:null,tab_switches:0,overtime:false};

test("stored multiple-choice indexes render as option text while written answers stay intact",async({page})=>{
 await page.route('**/api/exams/17',route=>route.fulfill({json:{...paper,status:"submitted",score:75,questions:questions.map((q,i)=>({...q,body:i===0?"0":"SQL ile raporlama sorguları hazırladım.",awarded:20,feedback:"Kaydedildi."}))}}));
 await page.goto('/sinav/17');await expect(page.getByRole('heading',{name:'Sınav sonucu',exact:true})).toBeVisible();
 await expect(page.getByRole('article').first().locator('pre')).toHaveText('len(kayitlar)');
 await expect(page.getByRole('article').nth(1).locator('pre')).toHaveText('SQL ile raporlama sorguları hazırladım.');
 await expect(page.getByRole('link',{name:'← Başvuruma dön',exact:true})).toHaveAttribute('href','/aday/basvurular/26#degerlendirme');
 for(const width of [320,390,1440]){await page.setViewportSize({width,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
});

test("submission still sends the stored index and immediately displays the selected answer label",async({page})=>{
 let submitted:unknown;
 await page.route('**/api/exams/17',route=>route.fulfill({json:{...paper,status:'started',score:null,deadline:new Date(Date.now()+480000).toISOString(),questions}}));
 await page.route('**/api/exams/17/submit',route=>{submitted=route.request().postDataJSON();return route.fulfill({json:{...paper,status:'submitted',score:100,questions:questions.map((q,i)=>({...q,body:i===0?'1':'SQL proje örneği.',awarded:q.points,feedback:'Kaydedildi.'}))}});});
 await page.goto('/sinav/17');await page.getByRole('radio',{name:'kayitlar.size()',exact:true}).check();
 await page.getByRole('textbox').fill('SQL proje örneği.');await page.getByRole('button',{name:'Teslim et',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Sınav sonucu',exact:true})).toBeVisible();
 expect(submitted).toEqual({answers:[{question_id:1,body:'1'},{question_id:2,body:'SQL proje örneği.'}]});
 await expect(page.getByRole('article').first().locator('pre')).toHaveText('kayitlar.size()');
});

test("unknown legacy indexes do not fabricate an answer or expose a raw index",async({page})=>{
 await page.route('**/api/exams/17',route=>route.fulfill({json:{...paper,status:'submitted',score:0,questions:[{...questions[0],body:'99',awarded:0,feedback:'Kayıt bilgisi.'}]}}));
 await page.goto('/sinav/17');await expect(page.getByRole('article').locator('pre')).toHaveText('Seçenek bilgisi bulunamadı.');
});

test("long position names and answers fit narrow screens before, during and after an exam",async({page})=>{
 let status="ready";
 await page.route('**/api/exams/17',route=>route.fulfill({json:{...paper,status,job_title:"Akış Doğrulama abcdef0123456789abcdef0123",score:75,questions:questions.map((q,i)=>({...q,body:i===0?'0':'Yanıt'.repeat(60),awarded:20,feedback:'Kaydedildi.'}))}}));
 for(const state of ["ready","started","submitted"]){
  status=state;
  for(const width of [320,390]){
   await page.setViewportSize({width,height:844});await page.goto('/sinav/17');
   await expect(page.getByRole('heading',{name:state==='submitted'?'Sınav sonucu':'Sınav',exact:true})).toBeVisible();
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
 }
});
