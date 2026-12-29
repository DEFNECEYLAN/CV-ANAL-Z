import {test, expect} from "@playwright/test";

test("invalid fields explain the correction without sending credentials", async ({page}) => {
  let requests = 0;
  await page.route("**/api/auth/**", route => {requests++; return route.fulfill({status:500,json:{}});});
  await page.goto("/giris");
  await page.getByRole("button", {name:"Giriş yap",exact:true}).click();
  await expect(page.getByLabel("E-posta adresi")).toBeFocused();
  await expect(page.getByText("E-posta adresinizi yazın.",{exact:true})).toBeVisible();
  await page.getByRole("button", {name:"Aday hesabı oluşturun",exact:true}).click();
  await expect(page.getByLabel("Ad soyad")).toBeFocused();
  await page.getByLabel("Ad soyad").fill(" A ");
  await page.getByLabel("E-posta adresi").fill("wrong-address");
  await page.getByLabel("Şifre", {exact:true}).fill("short");
  await page.getByRole("button", {name:"Aday hesabı oluştur",exact:true}).click();
  await expect(page.getByLabel("Ad soyad")).toBeFocused();
  await expect(page.locator("#email-error")).toContainText("Geçerli bir e-posta");
  await expect(page.locator("#password-error")).toContainText("en az 8 karakter");
  expect(requests).toBe(0);
});

test("password visibility and mode changes keep secrets concealed by default", async ({page}) => {
  await page.goto("/giris");
  const password = page.getByLabel("Şifre", {exact:true});
  await password.fill("Isolated-test-password7");
  await page.getByLabel("E-posta adresi").fill("candidate@example.com");
  await page.getByRole("button",{name:"Şifreyi göster",exact:true}).click();
  await expect(password).toHaveAttribute("type","text");
  await page.getByRole("button",{name:"Aday hesabı oluşturun",exact:true}).click();
  await expect(password).toHaveValue("");
  await expect(password).toHaveAttribute("type","password");
  await expect(password).toHaveAttribute("autocomplete","new-password");
  await expect(page.getByLabel("E-posta adresi")).toHaveValue("candidate@example.com");
});

test("pending submission locks the form and a server error allows correction", async ({page}) => {
  let count = 0;
  let release!: () => void;
  const gate = new Promise<void>(resolve => {release = resolve;});
  await page.route("**/api/auth/login", async route => {
    count++;
    const data = route.request().postDataJSON();
    expect(data.email).toBe("candidate@example.com");
    expect(data.password).toBe(" isolated-test-password ");
    await gate;
    await route.fulfill({status:401,json:{detail:"E-posta veya şifre hatalı."}});
  });
  await page.goto("/giris");
  await page.getByLabel("E-posta adresi").fill(" candidate@example.com ");
  await page.getByLabel("Şifre",{exact:true}).fill(" isolated-test-password ");
  await page.getByRole("button",{name:"Giriş yap",exact:true}).click();
  await expect(page.getByLabel("E-posta adresi")).toBeDisabled();
  await expect(page.getByRole("button",{name:"Aday hesabı oluşturun",exact:true})).toBeDisabled();
  await page.locator("form").evaluate(form => {
    form.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true}));
  });
  release();
  await expect(page.locator(".auth-server-error")).toBeFocused();
  await expect(page.locator(".auth-server-error")).toHaveText("E-posta veya şifre hatalı.");
  await expect(page.getByLabel("E-posta adresi")).toBeEnabled();
  await expect(page.getByLabel("Şifre",{exact:true})).toHaveValue(" isolated-test-password ");
  expect(count).toBe(1);
});

test("mobile form starts near the top and neither mode overflows", async ({page}) => {
  for (const width of [320,390,768,1440]) {
    await page.setViewportSize({width,height:900});
    await page.goto("/giris");
    for (const register of [false,true]) {
      if (register) await page.getByRole("button",{name:"Aday hesabı oluşturun",exact:true}).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      if (width <= 390) {
        const title = await page.getByRole("heading",{level:1}).boundingBox();
        expect(title!.y).toBeLessThan(220);
        const submit=page.getByRole("button",{name:register ? "Aday hesabı oluştur" : "Giriş yap",exact:true});if(register)await submit.scrollIntoViewIfNeeded();await expect(submit).toBeInViewport();
      }
    }
  }
});

test("switching between login and registration resets to the page top without focus scrolling",async({page})=>{
  for(const width of [320,390,768,1440]){
    await page.setViewportSize({width,height:800});await page.goto("/giris");
    const titleTop=await page.locator("#auth-title").evaluate(element=>element.getBoundingClientRect().top);
    const storyTop=await page.locator(".auth-story-copy").evaluate(element=>element.getBoundingClientRect().top);
    await page.getByRole("button",{name:"Aday hesabı oluşturun",exact:true}).click();
    await expect(page.getByLabel("Ad soyad",{exact:true})).toBeFocused();
    await expect.poll(()=>page.evaluate(()=>scrollY)).toBeLessThan(2);
    expect(await page.locator("#auth-title").evaluate(element=>element.getBoundingClientRect().top)).toBeCloseTo(titleTop,0);
    if(width>650)expect(await page.locator(".auth-story-copy").evaluate(element=>element.getBoundingClientRect().top)).toBeCloseTo(storyTop,0);
    await page.getByRole("button",{name:"Giriş yapın",exact:true}).click();
    await expect(page.getByLabel("E-posta adresi",{exact:true})).toBeFocused();
    await expect.poll(()=>page.evaluate(()=>scrollY)).toBeLessThan(2);
  }
});
