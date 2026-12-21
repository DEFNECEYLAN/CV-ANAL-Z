import {test,expect,type Page} from "@playwright/test";
import {readFile} from "node:fs/promises";

async function auth(page:Page,role="candidate"){
  await page.route("**/api/auth/me",route=>route.fulfill({json:{role,name:"İş Akışı Adayı",email:"business-check@example.com",token:""}}));
  await page.route("**/api/notifications/unread-count",route=>route.fulfill({json:{unread_count:0,latest_id:0}}));
}

test("account settings enforce matching passwords and show unavailable email service honestly",async({page})=>{
  await auth(page);let changed=0;await page.route("**/api/account",route=>route.fulfill({json:{name:"Aday",email:"business-check@example.com",email_verified:false,email_service_ready:false}}));await page.route("**/api/account/password",route=>{changed++;const body=route.request().postDataJSON();expect(body.current_password).toBe("Old-Secure-Password!7");expect(body.new_password).toBe("New-Secure-Password!7");return route.fulfill({json:{ok:true}});});await page.route("**/api/auth/email-service",route=>route.fulfill({json:{available:false}}));
  await page.goto("/aday/ayarlar");await expect(page.getByRole("button",{name:"Doğrulama bağlantısı gönder",exact:true})).toBeDisabled();await expect(page.getByText("E-posta hizmeti henüz yapılandırılmadı.",{exact:false})).toBeVisible();const form=page.getByRole("form",{name:"Şifre değiştirme",exact:true});await form.getByLabel("Mevcut şifre",{exact:true}).fill("Old-Secure-Password!7");await form.getByLabel("Yeni şifre",{exact:true}).fill("New-Secure-Password!7");await form.getByLabel("Yeni şifre tekrar",{exact:true}).fill("Another-Password!7");await form.getByRole("button",{name:"Şifreyi değiştir ve oturumları kapat",exact:true}).click();await expect(page.getByRole("alert").filter({hasText:"Yeni şifreler eşleşmiyor."})).toBeVisible();expect(changed).toBe(0);await form.getByLabel("Yeni şifre tekrar",{exact:true}).fill("New-Secure-Password!7");await form.getByRole("button",{name:"Şifreyi değiştir ve oturumları kapat",exact:true}).click();await expect(page).toHaveURL(/\/giris$/);expect(changed).toBe(1);await page.getByRole("link",{name:"Şifremi unuttum",exact:true}).click();await expect(page.getByRole("button",{name:"Sıfırlama bağlantısı iste",exact:true})).toBeDisabled();
});
