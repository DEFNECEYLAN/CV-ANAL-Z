import {test,expect} from "@playwright/test";

test("home explains the actual three-stage workflow and keeps its main action visible",async({page})=>{
  await page.goto("/");
  const steps=page.locator(".process-columns article");await expect(steps).toHaveCount(3);
  await expect(steps.nth(0).getByRole("heading")).toHaveText("Pozisyonunuzu seçin");
  await expect(steps.nth(1).getByRole("heading")).toHaveText("CV’nizi seçin");
  await expect(steps.nth(2).getByRole("heading")).toHaveText("Analiz sonucunu görün");
  await expect(page.locator(".hero-footnote")).toContainText("Analiz başvuru göndermez");
  for(const width of [320,390,768,1024,1440,1920]){
    await page.setViewportSize({width,height:900});await page.evaluate(()=>window.scrollTo(0,0));
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    const box=await page.locator(".hero-actions .portal-button").boundingBox();expect(box).not.toBeNull();expect(box!.y+box!.height).toBeLessThan(900);
  }
  await page.setViewportSize({width:390,height:844});
  await page.getByRole("navigation",{name:"Ana gezinme"}).getByRole("link",{name:"Nasıl çalışır?",exact:true}).click();
  await expect(page).toHaveURL(/#surec$/);await expect(page.getByRole("heading",{name:"Üç adımda CV analizi.",exact:true})).toBeInViewport();
});

test("home remains readable with reduced motion and keyboard navigation",async({page})=>{
  await page.emulateMedia({reducedMotion:"reduce"});await page.goto("/");
  await page.keyboard.press("Tab");await expect(page.getByRole("link",{name:"İçeriğe geç",exact:true})).toBeFocused();
  await page.keyboard.press("Enter");await expect(page.locator("#main-content")).toBeFocused();
  expect(await page.locator(".sheet-row").evaluateAll(rows=>rows.every(row=>getComputedStyle(row).opacity==="1"))).toBe(true);
  expect(await page.evaluate(()=>document.getAnimations().filter(animation=>animation.playState==="running").length)).toBe(0);
});

test("video starts on request and retry makes a new request after a loading failure",async({page})=>{
  let requests=0;
  await page.route("**/videos/cvdojo-tanitim.mp4*",route=>{requests++;return route.fulfill({status:503,body:"Temporarily unavailable"});});
  await page.goto("/");expect(requests).toBe(0);await expect(page.locator(".home-film-player video")).toHaveCount(0);
  await page.getByRole("button",{name:"CvDoJo tanıtım videosunu oynat",exact:true}).click();
  await expect(page.getByRole("alert").filter({hasText:"Video yüklenemedi"})).toBeVisible();const first=requests;expect(first).toBeGreaterThan(0);
  await page.getByRole("button",{name:"Yeniden dene",exact:true}).click();
  await expect.poll(()=>requests).toBeGreaterThan(first);await expect(page.getByRole("alert").filter({hasText:"Video yüklenemedi"})).toBeVisible();
  await expect(page.locator(".home-film-player video")).toBeFocused();
});
