import {test,expect,type Page} from "@playwright/test";
import {dataFor,job,application} from "./support/mobile-fixtures";

async function setup(page:Page,role="candidate"){
 const data:Record<string,unknown>={...dataFor(role),"/auth/me":{name:"oğuz kağan kahraman",email:"oguz@example.com",role,token:""}};
 await page.route("**/api/**",route=>{const key=new URL(route.request().url()).pathname.replace("/api","");return route.fulfill(key in data?{json:data[key]}:{status:404,json:{detail:"Kontrol verisi bulunamadı."}});});
 return data;
}

test("table identifies repeat applications, keeps scores inline and row actions independent",async({page})=>{
 const data=await setup(page,"recruiter");data['/applications']=[{...application,full_name:"oğuz kağan kahraman"},{...application,id:21,full_name:"oğuz kağan kahraman",email:application.email.toUpperCase(),score:41}];
 await page.goto('/ik');const rows=page.locator('.recruiter-table tbody tr');await expect(rows).toHaveCount(2);
 await expect(rows.first().getByRole('link',{name:'Oğuz Kağan Kahraman',exact:true})).toBeVisible();await expect(page.getByText('Tekrarlayan başvuru',{exact:true})).toHaveCount(2);
 await expect(rows.first().locator('.recruiter-stage-control label')).toHaveCount(0);await expect(rows.first().getByRole('combobox',{name:'Aşama',exact:true})).toBeVisible();
 const score=rows.first().locator('.recruiter-score-badge');const rect=await score.evaluate(el=>{const a=el.children[0].getBoundingClientRect(),b=el.children[1].getBoundingClientRect();return a.bottom>=b.top&&b.bottom>=a.top;});expect(rect).toBe(true);
 await rows.first().getByRole('checkbox').check();await expect(page).toHaveURL(/\/ik$/);await expect(rows.first().getByRole('checkbox')).toBeChecked();
 await rows.first().locator('td[data-label="Pozisyon"]').click();await expect(page).toHaveURL(/\/ik\/aday\/21$/);
});

for(const role of ['candidate','recruiter'])test(`shared account menu, notification bell and footer work at phone width for ${role}`,async({page})=>{
 await setup(page,role);await page.setViewportSize({width:320,height:844});await page.goto(role==='candidate'?'/aday/profil':'/ik/ilanlar');
 await expect(page.locator('.workspace-account-menu')).toHaveCount(1);const summary=page.getByLabel('Oğuz Kağan Kahraman — kullanıcı menüsü',{exact:true});await summary.click();await expect(page.getByRole('link',{name:'Hesap ayarları',exact:true})).toBeVisible();
 await page.keyboard.press('Escape');await expect(page.locator('.workspace-account-menu')).not.toHaveAttribute('open','');
 if(role==='recruiter'){await summary.click();await page.getByRole('link',{name:'Profilim',exact:true}).click();await expect(page.getByRole('region',{name:'Kullanıcı profili',exact:true})).toContainText('İnsan Kaynakları');}
 await page.getByRole('link',{name:'Bildirimler',exact:true}).click();await expect(page.getByRole('heading',{name:'Bildirim merkezi',exact:true})).toBeVisible();
 await expect(page.getByRole('link',{name:role==='candidate'?'CvDoJo özetim':'CvDoJo İK panosu',exact:true})).toBeVisible();
 await expect(page.locator('.site-footer')).toContainText('Defne Ceylan tarafından geliştirildi');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test("notification counters distinguish loaded rows from account total and update together",async({page})=>{
 const data=await setup(page);const initial=data['/notifications'] as {items:{id:number;read_at:string|null}[];unread_count:number};let marked=false;
 await page.route('**/api/notifications?*',route=>route.fulfill({json:{...initial,unread_count:marked?1:2,items:initial.items.map((row,index)=>({...row,read_at:index===0&&marked?'2026-12-19T10:00:00Z':null}))}}));
 await page.route('**/api/notifications/*/read',route=>{marked=true;return route.fulfill({json:{id:1,read_at:'2026-12-19T10:00:00Z',unread_count:1,latest_id:2,unread_by_kind:{message:1}}});});
 await page.goto('/aday/bildirimler');await expect(page.locator('.notification-unread-summary strong')).toHaveText('2');await expect(page.locator('.notification-count')).toHaveText('2');
 await page.getByRole('button',{name:'Okundu olarak işaretle',exact:true}).first().click();await expect(page.locator('.notification-unread-summary strong')).toHaveText('1');await expect(page.locator('.notification-count')).toHaveText('1');await expect(page.getByText('Okundu',{exact:true})).toBeVisible();
});

test("application stages and profile save explanation remain clear without nested navigation",async({page})=>{
 await setup(page);await page.goto('/aday/basvurular');await expect(page.locator('.application-progress')).toHaveCount(2);await expect(page.locator('.application-progress [aria-current="step"]')).toHaveCount(2);
 await page.getByRole('link',{name:'Profilim',exact:true}).click();await expect(page.getByRole('button',{name:'Değişiklikleri kaydet',exact:true})).toBeDisabled();await expect(page.locator('#profile-save-help')).toContainText('Kaydedilecek yeni bir değişiklik yok');
 await expect(page.getByRole('navigation',{name:'Profil ve belgeler',exact:true})).toHaveCount(0);await page.getByLabel('Mesleki başlık',{exact:true}).fill('Backend uzmanı');await expect(page.getByRole('button',{name:'Değişiklikleri kaydet',exact:true})).toBeEnabled();
});
