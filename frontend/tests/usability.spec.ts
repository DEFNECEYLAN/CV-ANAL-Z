import {test,expect,type Page} from "@playwright/test";
import {formatDateTime,parseDate} from "../src/lib/dates";

const session={name:"Kullanım Kontrolü",email:"usability@example.com",role:"recruiter",token:""};
const rows=[{id:21,full_name:"Deniz Aday",email:"deniz@example.com",job_id:10,job_title:"Backend",score:80,stage:"basvuru",created_at:"2026-12-01T10:00:00Z"}];
async function recruiter(page:Page){
  await page.route("**/api/**",route=>{
    const path=new URL(route.request().url()).pathname.replace("/api","");
    const data:Record<string,unknown>={"/auth/me":session,"/notifications/unread-count":{unread_count:0},"/stats":{jobs:1,applications:1,average_score:80,advanced:0},"/applications":rows};
    return route.fulfill(path in data?{json:data[path]}:{status:503,json:{detail:"Kayıt şu anda alınamadı."}});
  });
}

test("temporary session and logout failures keep the recruiter in the workspace",async({page})=>{
  await recruiter(page);let unavailable=true;
  await page.route("**/api/auth/me",route=>route.fulfill(unavailable?{status:503,json:{detail:"Bağlantı geçici olarak kesildi."}}:{json:session}));
  await page.goto("/ik");await expect(page.getByRole("alert").filter({hasText:"Bağlantı geçici"})).toBeVisible();await expect(page).toHaveURL(/\/ik$/);
  unavailable=false;await page.getByRole("button",{name:"Yeniden dene",exact:true}).click();await expect(page.getByRole("heading",{name:"Aday panosu",exact:true})).toBeVisible();
  await page.locator(".workspace-account-menu > summary").click();await page.getByRole("button",{name:"Oturumu kapat",exact:true}).click();
  await expect(page.getByRole("alert").filter({hasText:"Kayıt şu anda alınamadı."})).toBeVisible();await expect(page.getByRole("heading",{name:"Aday panosu",exact:true})).toBeVisible();
  await expect(page.getByRole("button",{name:"Oturumu kapat",exact:true})).toBeEnabled();
});

test("list filters survive reload and the return from an unavailable candidate",async({page})=>{
  const errors:string[]=[];page.on("pageerror",e=>errors.push(e.message));
  await recruiter(page);await page.goto("/ik");
  await page.getByLabel("Pozisyon filtresi",{exact:true}).selectOption("10");await page.getByLabel("Sıralama",{exact:true}).selectOption("score_desc");await page.getByLabel("Aday veya pozisyon ara",{exact:true}).fill("Deniz");
  await page.getByRole("button",{name:"Aşama panosu",exact:true}).click();await page.reload();
  await expect(page.getByLabel("Pozisyon filtresi",{exact:true})).toHaveValue("10");await expect(page.getByLabel("Aday veya pozisyon ara",{exact:true})).toHaveValue("Deniz");await expect(page.getByRole("button",{name:"Aşama panosu",exact:true})).toHaveAttribute("aria-pressed","true");
  await page.locator('a[href="/ik/aday/21"]').click();await expect(page.getByRole("alert").filter({hasText:"Kayıt şu anda alınamadı."})).toBeVisible();
  await page.getByRole("link",{name:"Panele dön",exact:true}).click();await expect(page.getByLabel("Sıralama",{exact:true})).toHaveValue("score_desc");await expect(page.getByLabel("Aday veya pozisyon ara",{exact:true})).toHaveValue("Deniz");
  await page.goto("/ik/karsilastir?adaylar=21,22");await page.reload();await expect(page.getByRole("link",{name:"← Aday panosuna dön",exact:true})).toHaveAttribute("href",/q=Deniz/);expect(errors).toEqual([]);
});

test("an unavailable requested job explains the problem on the first step",async({page})=>{
  await page.route("**/api/**",route=>{
    const path=new URL(route.request().url()).pathname.replace("/api","");
    const data:Record<string,unknown>={"/auth/me":{...session,role:"candidate"},"/jobs":[],"/candidate/cvs":{items:[]},"/candidate/saved-jobs/ids":{job_ids:[],max_items:100},"/notifications/unread-count":{unread_count:0},"/exams":[]};
    return route.fulfill({json:data[path]??[]});
  });
  await page.goto("/aday?job=999");await expect(page.getByRole("alert").filter({hasText:"Seçtiğiniz ilan şu anda yayında değil"})).toBeVisible();
});

test("timestamps with and without a UTC suffix agree in Türkiye time",()=>{
  expect(parseDate("2026-12-01T10:00:00").toISOString()).toBe("2026-12-01T10:00:00.000Z");
  expect(formatDateTime("2026-12-01T10:00:00")).toBe(formatDateTime("2026-12-01T10:00:00Z"));
  expect(formatDateTime("2026-12-01T10:00:00Z")).toContain("13:00");
  expect(formatDateTime("geçersiz")).toBe("Tarih bilgisi yok");
});
