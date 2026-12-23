import {test,expect} from "@playwright/test";
import {dataFor} from "./support/mobile-fixtures";

for(const role of ['candidate','recruiter'])test(`account names use the phone row without crowding the bell for ${role}`,async({page})=>{
 const data:Record<string,unknown>={...dataFor(role)};
 await page.route('**/api/**',route=>{const key=new URL(route.request().url()).pathname.replace(/^\/api/,'');return route.fulfill({json:data[key]??{}});});
 for(const name of ['Defne Ceylan','Oğuz Kağan Kahraman','Ayşegül Deniz Yılmaz İnsan Kaynakları Ve Organizasyon Geliştirme Yöneticisi']){
  for(const count of [0,105]){
   data['/auth/me']={role,name,email:'header-check@example.com',token:''};data['/notifications/unread-count']={unread_count:count};
   await page.goto(role==='candidate'?'/aday/profil':'/ik/ilanlar');
   const summary=page.locator('.workspace-account-menu>summary');const text=summary.locator('span');const bell=page.getByRole('link',{name:'Bildirimler',exact:true});
   await expect(summary).toHaveAttribute('aria-label',`${name} — kullanıcı menüsü`);
   await expect(summary).toHaveAttribute('title',name);
   if(count)await expect(bell.locator('.notification-count')).toHaveText('99+');else await expect(bell.locator('.notification-count')).toHaveCount(0);
   for(const width of [320,390,600,650,768,1440]){
    await page.setViewportSize({width,height:844});
    const bounds=await text.evaluate(el=>({width:el.getBoundingClientRect().width,scrollWidth:el.scrollWidth,clientWidth:el.clientWidth,height:el.getBoundingClientRect().height,lineHeight:parseFloat(getComputedStyle(el).lineHeight)}));
    if(width<=600){
     if(name.length<25)expect(bounds.scrollWidth,`${name} must remain fully readable at ${width}px with ${count} notifications`).toBeLessThanOrEqual(bounds.clientWidth+1);
     else {expect(bounds.width).toBeGreaterThan(140);expect(bounds.height).toBeLessThanOrEqual(bounds.lineHeight*2+2);}
    }
    const a=await bell.boundingBox(),b=await summary.boundingBox();expect(a!.x+a!.width).toBeLessThanOrEqual(b!.x+1);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
   }
   await page.setViewportSize({width:320,height:844});await summary.click();await expect(page.getByRole('link',{name:'Hesap ayarları',exact:true})).toBeVisible();
   const popup=await page.locator('.workspace-account-options').boundingBox();expect(popup!.x).toBeGreaterThanOrEqual(0);expect(popup!.x+popup!.width).toBeLessThanOrEqual(320);
   await page.keyboard.press('Escape');await expect(page.locator('.workspace-account-menu')).not.toHaveAttribute('open','');
  }
 }
});
