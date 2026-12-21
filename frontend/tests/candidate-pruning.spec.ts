import {test,expect,type Page} from "@playwright/test";
import {dataFor,application} from "./support/mobile-fixtures";

const removed=['/aday/analiz/karsilastir','/aday/kaydedilenler','/aday/taslaklar','/aday/mulakatlar'];
async function setup(page:Page){
 const data:Record<string,unknown>=dataFor('candidate');const obsolete:string[]=[];
 await page.route('**/api/**',route=>{const key=new URL(route.request().url()).pathname.replace('/api','');if(/saved-jobs|\/draft|cvs\/compare|^\/exams$|^\/jobs\/\d+\/exam$/.test(key))obsolete.push(key);return route.fulfill({json:data[key]??{}});});
 return {data,obsolete};
}

test('candidate screens have no removed navigation or background feature requests',async({page})=>{
 const {obsolete}=await setup(page);
 for(const path of ['/aday/ozet','/aday','/aday/basvurular','/aday/cvler','/aday/analiz','/aday/profil']){
  await page.goto(path);await expect(page.locator('h1').first()).toBeVisible();
  for(const href of removed)await expect(page.locator(`a[href^="${href}"]`)).toHaveCount(0);
  await expect(page.locator('a[href^="/sinav/"]')).toHaveCount(0);
  await expect(page.getByRole('button',{name:'İlanı kaydet',exact:true})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Başvuruyu taslak olarak kaydet',exact:true})).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 }
 expect(obsolete).toEqual([]);
});

for(const path of removed)test(`retired candidate route is not available: ${path}`,async({page})=>{
 await setup(page);const response=await page.goto(path);expect(response?.status()).toBe(404);
});

test('three-step CV flow preserves the cover letter and submits directly without a draft',async({page})=>{
 const {obsolete}=await setup(page);let writes=0;
 await page.route('**/api/applications',route=>{writes++;expect(route.request().postDataBuffer()?.toString()).toContain('API projem ile katkı sunacağım.');return route.fulfill({json:application});});
 await page.goto('/aday?job=10');await page.getByLabel('Özgeçmiş kaynağı',{exact:true}).selectOption('library');await page.getByLabel('Kayıtlı CV',{exact:true}).selectOption('7');
 await page.locator('summary').filter({hasText:/^Ön yazı \(isteğe bağlı\)$/}).click();await page.getByLabel('Ön yazı',{exact:true}).fill('API projem ile katkı sunacağım.');
 await page.getByRole('button',{name:'Analiz sonucunu gör',exact:true}).click();await expect(page.getByRole('heading',{name:'Analiziniz hazır',exact:true})).toBeVisible();expect(writes).toBe(0);
 await page.getByRole('button',{name:'Başvuruyu gönder',exact:true}).click();await expect(page.getByRole('heading',{name:'Başvurunuz kaydedildi.',exact:true})).toBeVisible();expect(writes).toBe(1);expect(obsolete).toEqual([]);
});

test('interview and assessment remain inside the owned application detail',async({page})=>{
 const {data}=await setup(page);data['/candidate/applications/20']={...application,exam_id:8,exam_status:'ready'};
 await page.goto('/aday/basvurular/20');await expect(page.getByRole('region',{name:'Mülakat takvimi',exact:true})).toBeVisible();const exam=page.getByRole('region',{name:'Başvuruya ait mesleki değerlendirme',exact:true});await expect(exam.getByRole('link')).toHaveAttribute('href','/sinav/8');await expect(page.getByRole('link',{name:'Tüm görüşmelerimi gör ↗',exact:true})).toHaveCount(0);
 await expect(page.getByRole('link',{name:'← Başvurularıma dön',exact:true})).toHaveAttribute('href','/aday/basvurular');
});
