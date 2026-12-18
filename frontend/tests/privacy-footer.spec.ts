import {test,expect} from "@playwright/test";
import {PRIVACY_NOTICE_KEY,PRIVACY_NOTICE_ACCEPTED} from "../src/lib/privacy-notice";

test.use({storageState:{cookies:[],origins:[]}});

test("first visit acknowledgement persists, while the shared footer reopens the notice",async({page})=>{
 await page.goto("/giris");const dialog=page.getByRole("dialog",{name:"KVKK bilgilendirmesi",exact:true});await expect(dialog).toBeVisible();
 await expect(dialog.locator("#privacy-title")).toBeFocused();
 await dialog.getByRole("button",{name:"Okudum, kabul ediyorum",exact:true}).click();await expect(dialog).not.toBeVisible();
 expect(await page.evaluate(key=>localStorage.getItem(key),PRIVACY_NOTICE_KEY)).toBe(PRIVACY_NOTICE_ACCEPTED);
 await page.reload();await expect(page.getByRole("heading",{name:"Tekrar hoş geldiniz",exact:true})).toBeVisible();await expect(dialog).not.toBeVisible();
 const footer=page.locator(".site-footer");await expect(footer).toContainText("Defne Ceylan tarafından geliştirildi");await footer.getByRole("button",{name:"KVKK bilgilendirmesi",exact:true}).click();await expect(dialog).toBeVisible();await page.keyboard.press("Escape");await expect(dialog).not.toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.style.overflow)).not.toBe("hidden");
});

test("dismissal is not stored as acceptance and storage restrictions do not break the site",async({page})=>{
 await page.goto("/giris");const dialog=page.getByRole("dialog",{name:"KVKK bilgilendirmesi",exact:true});await dialog.getByRole("button",{name:"Şimdi değil",exact:true}).click();
 expect(await page.evaluate(key=>localStorage.getItem(key),PRIVACY_NOTICE_KEY)).toBeNull();await page.reload();await expect(dialog).toBeVisible();
 await page.evaluate(()=>{Storage.prototype.setItem=()=>{throw new DOMException("Storage blocked","SecurityError");};});
 await dialog.getByRole("button",{name:"Okudum, kabul ediyorum",exact:true}).click();await expect(dialog).not.toBeVisible();
 await page.reload();await expect(dialog).toBeVisible();
});

test("notice fits a small phone and the common credit appears on public routes",async({page})=>{
 await page.setViewportSize({width:320,height:640});await page.goto("/");const dialog=page.getByRole("dialog",{name:"KVKK bilgilendirmesi",exact:true});await expect(dialog).toBeVisible();
 const box=await dialog.boundingBox();expect(box!.width).toBeLessThanOrEqual(320);expect(box!.height).toBeLessThanOrEqual(640);
 await expect(dialog.getByRole("button",{name:"Okudum, kabul ediyorum",exact:true})).toBeInViewport();
 await dialog.getByRole("button",{name:"Okudum, kabul ediyorum",exact:true}).click();
 for(const url of ["/","/giris","/sifremi-unuttum"]){await page.goto(url);await page.locator(".site-footer").scrollIntoViewIfNeeded();await expect(page.locator(".site-footer")).toContainText("Defne Ceylan tarafından geliştirildi");await expect(page.getByRole("contentinfo")).toHaveCount(1);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
});
