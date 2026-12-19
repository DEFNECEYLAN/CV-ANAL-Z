import {test,expect} from "@playwright/test";

test("candidate account details prefill, persist, refresh the header and preserve input after a failure",async({page})=>{
 let account={name:"Defne Ceylan",first_name:"Defne",last_name:"Ceylan",birth_date:"2000-05-12",phone:"+905321234567",email:"account-review@example.com",role:"candidate",email_verified:true,email_service_ready:false};let fail=true,writes=0;
 await page.route("**/api/**",route=>{const key=new URL(route.request().url()).pathname.replace("/api","");if(key==="/account"&&route.request().method()==="PATCH"){writes++;if(fail)return route.fulfill({status:503,json:{detail:"Güncelleme şu anda tamamlanamadı."}});const data=route.request().postDataJSON();account={...account,...data,name:data.first_name+" "+data.last_name};return route.fulfill({json:account});}return route.fulfill({json:key==="/auth/me"?{...account,token:""}:key==="/account"?account:{unread_count:0}});});
 await page.goto("/aday/ayarlar");const form=page.getByRole("form",{name:"Kişisel hesap bilgileri",exact:true});await expect(form.getByLabel("Ad",{exact:true})).toHaveValue("Defne");await expect(form.getByLabel("Doğum tarihi",{exact:true})).toHaveValue("2000-05-12");
 await form.getByLabel("Ad",{exact:true}).fill("İpek");await form.getByRole("button",{name:"Bilgilerimi kaydet",exact:true}).click();await expect(form.getByRole("alert")).toContainText("Güncelleme şu anda");await expect(form.getByLabel("Ad",{exact:true})).toHaveValue("İpek");
 fail=false;await form.getByRole("button",{name:"Bilgilerimi kaydet",exact:true}).click();await expect(form.getByRole("status")).toContainText("Hesap bilgileriniz güncellendi");await expect(page.locator(".workspace-account-menu > summary > span")).toHaveText("İpek Ceylan");await page.reload();await expect(form.getByLabel("Ad",{exact:true})).toHaveValue("İpek");
 await form.getByLabel("Telefon / İletişim numarası",{exact:true}).fill("123");await form.getByRole("button",{name:"Bilgilerimi kaydet",exact:true}).click();await expect(form.getByRole("alert")).toContainText("7–15 rakam");expect(writes).toBe(2);
});

test("recruiter reports page and API are absent and recruiter settings do not edit candidate details",async({page,request})=>{
 await page.route("**/api/auth/me",route=>route.fulfill({json:{name:"İK Yönetimi",email:"hr-review@example.com",role:"recruiter",token:""}}));await page.route("**/api/notifications/unread-count",route=>route.fulfill({json:{unread_count:0}}));await page.route("**/api/account",route=>route.fulfill({json:{name:"İK Yönetimi",email:"hr-review@example.com",role:"recruiter",email_verified:true,email_service_ready:false}}));
 await page.goto("/ik/ayarlar");await expect(page.getByRole("heading",{name:"Hesap ayarları",exact:true})).toBeVisible();await expect(page.getByRole("form",{name:"Kişisel hesap bilgileri",exact:true})).toHaveCount(0);await expect(page.getByRole("link",{name:"Raporlar",exact:true})).toHaveCount(0);await expect(page.locator(".site-footer")).toContainText("Defne Ceylan tarafından geliştirildi");
 const response=await page.goto("/ik/raporlar");expect(response?.status()).toBe(404);expect((await request.get("/api/recruiter/reports")).status()).toBe(404);
});

test("registration accepts eight-character and longer-than-128 passwords without a maxlength",async({page})=>{
 let submitted="";await page.route("**/api/auth/email-service",route=>route.fulfill({json:{available:false}}));await page.route("**/api/auth/register",route=>{submitted=route.request().postDataJSON().password;return route.fulfill({status:503,json:{detail:"Kontrollü bağlantı hatası."}});});
 await page.goto("/giris");await page.getByRole("button",{name:"Aday hesabı oluşturun",exact:true}).click();await page.getByLabel("Ad soyad",{exact:true}).fill("Kontrol Adayı");await page.getByLabel("E-posta adresi",{exact:true}).fill("password-review@example.com");const field=page.getByLabel("Şifre",{exact:true});await expect(field).not.toHaveAttribute("maxlength");await expect(field).toHaveAttribute("minlength","8");
 for(const value of ["Aa1!bcde","Aa1!"+"x".repeat(256)]){await field.fill(value);await page.getByRole("button",{name:"Aday hesabı oluştur",exact:true}).click();await expect(page.getByRole("alert").filter({hasText:"Kontrollü bağlantı hatası"})).toBeVisible();expect(submitted).toBe(value);}
});
