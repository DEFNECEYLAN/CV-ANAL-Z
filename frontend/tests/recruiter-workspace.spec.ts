import {test,expect,type Page} from "@playwright/test";

const initialRows=[
  {id:1,full_name:"İpek Yılmaz",email:"ipek@example.com",job_id:10,job_title:"Backend Geliştirici",score:88,exam_score:0,exam_status:"submitted",stage:"basvuru",created_at:"2026-11-18T10:00:00Z"},
  {id:2,full_name:"Deniz Akın",email:"deniz@example.com",job_id:10,job_title:"Backend Geliştirici",score:50,exam_score:null,exam_status:null,stage:"basvuru",created_at:"2026-11-17T10:00:00Z"},
  {id:3,full_name:"İpek Yılmaz",email:"IPEK@example.com",job_id:10,job_title:"Backend Geliştirici",score:80,exam_score:null,exam_status:"started",stage:"on_eleme",created_at:"2026-11-16T10:00:00Z"},
  {id:4,full_name:"Selin Kaya",email:"selin@example.com",job_id:20,job_title:"Veri Analisti",score:99,exam_score:null,exam_status:"ready",stage:"mulakat",created_at:"2026-11-15T10:00:00Z"},
  {id:5,full_name:"Ege Demir",email:"ege@example.com",job_id:10,job_title:"Backend Geliştirici",score:70,exam_score:null,exam_status:"cancelled",stage:"geri_cekildi",created_at:"2026-11-14T10:00:00Z"},
  {id:6,full_name:"Aslı Yıldız",email:"asli@example.com",job_id:10,job_title:"Backend Geliştirici",score:65,exam_score:null,exam_status:null,stage:"basvuru",created_at:"2026-11-13T10:00:00Z"},
];
async function fixture(page:Page,{empty=false,statsError=false,applicationsError=false}={}){
  let rows=empty?[]:initialRows.map(row=>({...row}));const writes:unknown[]=[];
  await page.route("**/api/**",async route=>{
    const path=new URL(route.request().url()).pathname.replace("/api","");
    if(path==="/auth/me")return route.fulfill({json:{role:"recruiter",name:"İK Görünüm Kontrolü",email:"recruiter-check@example.com",token:""}});
    if(path==="/notifications/unread-count")return route.fulfill({json:{unread_count:2,latest_id:9}});
    if(path==="/stats")return route.fulfill(statsError?{status:503,json:{detail:"Özet servisi alınamıyor."}}:{json:{jobs:2,applications:rows.length,average_score:75,advanced:1,by_stage:{}}});
    if(path==="/applications")return route.fulfill(applicationsError?{status:503,json:{detail:"Başvurular alınamıyor."}}:{json:rows});
    const match=path.match(/^\/applications\/(\d+)\/stage$/);
    if(match){const body=route.request().postDataJSON();writes.push(body);const row=rows.find(item=>item.id===Number(match[1]));expect(row).toBeDefined();expect(body.expected_stage).toBe(row!.stage);expect(body.reason.length).toBeGreaterThanOrEqual(10);rows=rows.map(item=>item.id===row!.id?{...item,stage:body.stage}:item);return route.fulfill({json:rows.find(item=>item.id===row!.id)});}
    return route.fulfill({status:404,json:{detail:"Beklenmeyen kontrol isteği"}});
  });
  return writes;
}
const checkbox=(page:Page,id:number)=>page.getByRole("checkbox",{name:new RegExp(`başvuru ${id}$`)});

test("progress cards keep names and repeat badges readable without horizontal columns",async({page})=>{
 await fixture(page);
 const stages=['basvuru','on_eleme','sinav','mulakat','teklif','elendi','geri_cekildi'];
 await page.route('**/api/applications',route=>route.fulfill({json:stages.map((stage,index)=>({...initialRows[0],id:100+index,full_name:'Defne Ceylan',email:'defne@example.com',stage,score:41+index}))}));
 await page.goto('/ik?view=board&sort=name');const cards=page.locator('.recruiter-progress-card');const first=page.locator('.recruiter-progress-card[data-application-id="100"]');await expect(cards).toHaveCount(7);
 await expect(page.locator('.recruiter-board')).toHaveCount(0);await expect(page.locator('.recruiter-progress-card .application-progress')).toHaveCount(5);
 await expect(page.locator('.recruiter-progress-card[data-application-id="105"]').locator('.application-progress')).toHaveCount(0);await expect(page.locator('.recruiter-progress-card[data-application-id="105"]')).toContainText('Süreç durumu: Elendi');
 await expect(page.locator('.recruiter-progress-card[data-application-id="106"]').getByRole('button',{name:'Aşamayı değiştir',exact:true})).toBeDisabled();
 for(const width of [320,390,768,1440]){
  await page.setViewportSize({width,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  const name=await first.getByRole('heading',{name:'Defne Ceylan',exact:true}).boundingBox();expect(name!.height).toBeLessThan(75);expect(name!.width).toBeGreaterThan(90);
  const badge=first.getByText('Tekrarlayan başvuru',{exact:true});expect((await badge.boundingBox())!.height).toBeLessThan(38);expect(await badge.evaluate(el=>parseFloat(getComputedStyle(el).fontSize))).toBeLessThanOrEqual(12);
  const active=page.locator('.recruiter-progress-card[data-application-id="103"]').locator('[aria-current="step"]');await expect(active).toHaveText('Mülakat');
  if(width===390)await first.screenshot({path:'../work/hr-progress-card-mobile.png'});
 }
 await page.screenshot({path:'../work/hr-progress-cards-desktop.png',fullPage:true});
 await first.getByRole('button',{name:'Aşamayı değiştir',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Aşama değişikliğini kaydedin',exact:true});await expect(dialog.getByLabel('Yeni aşama',{exact:true})).toBeFocused();
 await expect(dialog.getByRole('option',{name:'Geri çekildi',exact:true})).toHaveCount(0);await dialog.getByLabel('Yeni aşama',{exact:true}).selectOption('on_eleme');await dialog.getByRole('button',{name:'Vazgeç',exact:true}).click();await expect(first.locator('[aria-current="step"]')).toHaveText('Başvuru');
});

test("report links retain stage, job and Türkiye date boundaries and can be cleared",async({page})=>{
  await fixture(page);
  const rows=[
    {...initialRows[0],created_at:"2026-11-16T21:00:00Z"},
    {...initialRows[1],created_at:"2026-11-17T20:59:59Z"},
    {...initialRows[2],stage:"basvuru",created_at:"2026-11-17T21:00:00Z"},
    {...initialRows[3],stage:"basvuru",created_at:"2026-11-17T10:00:00Z"},
  ];
  await page.route("**/api/applications",route=>route.fulfill({json:rows}));
  await page.goto("/ik?job_id=10&stage=basvuru&start=2026-11-17&end=2026-11-17");
  await expect(page.getByLabel("Pozisyon filtresi",{exact:true})).toHaveValue("10");
  await expect(page.getByLabel("Aşama filtresi",{exact:true})).toHaveValue("basvuru");
  await expect(checkbox(page,1)).toBeVisible();await expect(checkbox(page,2)).toBeVisible();
  await expect(checkbox(page,3)).toHaveCount(0);await expect(checkbox(page,4)).toHaveCount(0);
  await page.getByRole("button",{name:"Rapor filtrelerini temizle",exact:true}).click();
  await expect(page).toHaveURL(/\/ik$/);
  await expect(checkbox(page,3)).toBeVisible();await expect(checkbox(page,4)).toBeVisible();
  await page.goto("/ik?job_id=10&stage=basvuru&start=2026-11-17&end=2026-11-17");
  await expect(checkbox(page,3)).toHaveCount(0);
  await page.getByRole("link",{name:"Pano",exact:true}).click();
  await expect(checkbox(page,3)).toBeVisible();await expect(checkbox(page,4)).toBeVisible();
});

test("recruiter filters and sorts table while global metrics retain their scope",async({page})=>{
  await fixture(page);await page.goto("/ik");await expect(checkbox(page,1)).toBeVisible();
  await page.getByRole("button",{name:"Liste görünümü",exact:true}).click();const table=page.getByRole("table");await expect(table.locator("tbody tr")).toHaveCount(6);
  await page.getByLabel("Sıralama",{exact:true}).selectOption("score_desc");await expect(table.locator("tbody tr").first()).toContainText("Selin Kaya");
  await page.getByLabel("Sıralama",{exact:true}).selectOption("score_asc");await expect(table.locator("tbody tr").first()).toContainText("Deniz Akın");
  await page.getByLabel("Aday veya pozisyon ara",{exact:true}).fill("İPEK");await expect(table.locator("tbody tr")).toHaveCount(2);
  await page.getByLabel("Aşama filtresi",{exact:true}).selectOption("basvuru");await expect(table.locator("tbody tr")).toHaveCount(1);await expect(table.locator("tbody tr").first()).toContainText("0 / 100");
  await page.getByText("Genel işe alım özeti",{exact:true}).click();await expect(page.getByRole("region",{name:"Genel işe alım özeti",exact:true}).getByText("6",{exact:true})).toBeVisible();
  await page.getByLabel("Pozisyon filtresi",{exact:true}).selectOption("20");await expect(page.getByRole("heading",{name:"Bu filtrelerle eşleşen başvuru yok.",exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Tüm başvuruları göster",exact:true}).click();await expect(table.locator("tbody tr")).toHaveCount(6);
  await page.setViewportSize({width:1440,height:1000});await page.screenshot({path:"../work/recruiter-table-desktop.png",fullPage:true});
  for(const width of [320,390,768,1024,1440]){await page.setViewportSize({width,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);if(width===390)await page.screenshot({path:"../work/recruiter-table-mobile.png",fullPage:true});}
});

test("comparison survives view changes, respects job and identity constraints and shows hidden selections",async({page})=>{
  await fixture(page);await page.goto("/ik");await checkbox(page,1).check();await expect(checkbox(page,3)).toBeDisabled();await expect(checkbox(page,4)).toBeDisabled();
  await page.getByRole("button",{name:"Liste görünümü",exact:true}).click();await expect(checkbox(page,1)).toBeChecked();await checkbox(page,2).check();await checkbox(page,6).check();await expect(checkbox(page,5)).toBeDisabled();
  await expect(page.getByRole("link",{name:/Seçilenleri karşılaştır/})).toHaveAttribute("href","/ik/karsilastir?adaylar=1,2,6");
  await page.getByLabel("Aday veya pozisyon ara",{exact:true}).fill("deniz");await expect(page.getByText("Seçtiğiniz 2 başvuru mevcut filtrenin dışında",{exact:false})).toBeVisible();
  await page.getByLabel("Aday veya pozisyon ara",{exact:true}).fill("");await page.getByRole("button",{name:"Aşama panosu",exact:true}).click();await expect(checkbox(page,2)).toBeChecked();
  await page.getByLabel("Pozisyon filtresi",{exact:true}).selectOption("20");await expect(page.getByText(/0\/3 başvuru seçildi/)).toBeVisible();await expect(checkbox(page,4)).toBeEnabled();
});

test("both views require confirmation for stage changes and preserve terminal withdrawals",async({page})=>{
  const writes=await fixture(page);await page.goto("/ik");await page.getByRole("button",{name:"Aşama panosu",exact:true}).click();const card=page.getByRole("article",{name:"Ege Demir",exact:true});await expect(card).not.toHaveAttribute("draggable");await expect(card.getByRole("button",{name:"Aşamayı değiştir",exact:true})).toBeDisabled();await expect(card).toContainText("Süreç durumu: Geri çekildi");
  await page.getByRole("button",{name:"Liste görünümü",exact:true}).click();const row=page.getByRole("row").filter({has:page.getByRole("link",{name:"Deniz Akın",exact:true})});await row.getByLabel("Aşama",{exact:true}).selectOption("mulakat");
  const dialog=page.getByRole("dialog",{name:"Aşama değişikliğini kaydedin",exact:true});await expect(dialog).toBeVisible();expect(writes).toHaveLength(0);await dialog.getByRole("button",{name:"Vazgeç",exact:true}).click();await expect(row.getByLabel("Aşama",{exact:true})).toHaveValue("basvuru");
  await row.getByLabel("Aşama",{exact:true}).selectOption("mulakat");await dialog.getByLabel("Değişiklik gerekçesi",{exact:true}).fill("Görüşmede teknik deneyimi ayrıntılı değerlendireceğiz.");await dialog.getByRole("button",{name:"Değişikliği kaydet",exact:true}).click();await expect(dialog).not.toBeVisible();await expect(row.getByLabel("Aşama",{exact:true})).toHaveValue("mulakat");expect(writes).toHaveLength(1);
  await page.getByRole("button",{name:"Aşama panosu",exact:true}).click();const updated=page.getByRole("article",{name:"Deniz Akın",exact:true});await expect(updated.locator('[aria-current="step"]')).toHaveText("Mülakat");await updated.getByRole("button",{name:"Aşamayı değiştir",exact:true}).click();await dialog.getByLabel("Yeni aşama",{exact:true}).selectOption("teklif");await dialog.getByLabel("Değişiklik gerekçesi",{exact:true}).fill("Görüşme kanıtları doğrultusunda teklif aşamasına geçiliyor.");await dialog.getByRole("button",{name:"Değişikliği kaydet",exact:true}).click();await expect(dialog).not.toBeVisible();await expect(updated.locator('[aria-current="step"]')).toHaveText("Teklif");expect(writes).toHaveLength(2);await page.screenshot({path:"../work/recruiter-board-desktop.png",fullPage:true});
});

test("summary failure leaves applications usable and application failure is not an empty result",async({page})=>{
  await fixture(page,{statsError:true});await page.goto("/ik");await expect(page.getByRole("alert").filter({hasText:"Özet servisi alınamıyor."})).toBeVisible();await expect(checkbox(page,1)).toBeVisible();
  await page.route("**/api/applications",route=>route.fulfill({status:503,json:{detail:"Başvurular alınamıyor."}}));await page.reload();await expect(page.getByRole("alert").filter({hasText:"Başvurular alınamıyor."})).toBeVisible();await expect(page.getByRole("heading",{name:"Henüz başvuru bulunmuyor.",exact:true})).toHaveCount(0);
  await page.route("**/api/applications",route=>route.fulfill({json:[]}));await page.getByRole("button",{name:"Verileri yenile",exact:true}).click();await expect(page.getByRole("heading",{name:"Henüz başvuru bulunmuyor.",exact:true})).toBeVisible();
});
