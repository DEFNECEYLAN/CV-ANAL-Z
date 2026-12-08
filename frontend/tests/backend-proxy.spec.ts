import {test,expect} from "@playwright/test";
import {proxyBackend} from "../src/lib/backend-proxy";

let originalFetch:typeof fetch;
let originalBinding:string|undefined;
let originalVercel:string|undefined;
test.beforeEach(()=>{
  originalFetch=globalThis.fetch;
  originalBinding=process.env.API_INTERNAL_URL;
  originalVercel=process.env.VERCEL;
  process.env.API_INTERNAL_URL="http://backend.internal/";
  delete process.env.VERCEL;
});
test.afterEach(()=>{
  globalThis.fetch=originalFetch;
  if(originalBinding===undefined)delete process.env.API_INTERNAL_URL;else process.env.API_INTERNAL_URL=originalBinding;
  if(originalVercel===undefined)delete process.env.VERCEL;else process.env.VERCEL=originalVercel;
});

test("binding is resolved per request and strips only the public API prefix",async()=>{
  const urls:string[]=[];
  globalThis.fetch=async(input)=>{urls.push(String(input));return Response.json({ok:true});};
  await proxyBackend(new Request("https://cv.example/api/jobs?level=Mid"));
  process.env.API_INTERNAL_URL="https://second.internal/service/";
  await proxyBackend(new Request("https://cv.example/api/auth/me"));
  expect(urls).toEqual(["http://backend.internal/jobs?level=Mid","https://second.internal/service/auth/me"]);
  process.env.VERCEL="1";delete process.env.API_INTERNAL_URL;
  expect((await proxyBackend(new Request("https://cv.example/api/health"))).status).toBe(503);
  expect(urls).toHaveLength(2);
});

test("multipart, cookies, CSRF and binary downloads preserve content without forwarding spoofed hosts",async()=>{
  const payload=new Uint8Array([0,1,128,255]);
  globalThis.fetch=async(input,init)=>{
    expect(String(input)).toBe("http://backend.internal/candidate/cvs");
    const headers=new Headers(init?.headers);
    expect(headers.get("host")).toBeNull();expect(headers.get("x-forwarded-host")).toBeNull();
    expect(headers.get("origin")).toBe("https://cv.example");
    expect(headers.get("cookie")).toBe("cvdojo_session=opaque");
    expect(headers.get("x-cvdojo-request")).toBe("1");
    expect(headers.get("content-type")).toContain("multipart/form-data; boundary=");
    const form=await new Response(init?.body,{headers}).formData();
    expect(await (form.get("cv") as File).text()).toBe("Python and SQL work experience");
    expect(init?.redirect).toBe("manual");
    const resultHeaders=new Headers({"Content-Type":"application/octet-stream","Content-Encoding":"gzip","Content-Length":"4","Server":"private","Content-Disposition":"attachment; filename=cv.txt"});
    resultHeaders.append("Set-Cookie","cvdojo_session=opaque; Path=/; HttpOnly; Secure; SameSite=Strict");
    resultHeaders.append("Set-Cookie","other=value; Path=/; HttpOnly");
    return new Response(payload,{status:201,headers:resultHeaders});
  };
  const form=new FormData();form.set("cv",new Blob(["Python and SQL work experience"],{type:"text/plain"}),"cv.txt");
  const response=await proxyBackend(new Request("https://cv.example/api/candidate/cvs",{method:"POST",body:form,headers:{Host:"evil.example","X-Forwarded-Host":"evil.example",Origin:"https://cv.example",Cookie:"cvdojo_session=opaque","X-CVDoJo-Request":"1"}}));
  expect(response.status).toBe(201);expect(new Uint8Array(await response.arrayBuffer())).toEqual(payload);
  expect(response.headers.getSetCookie()).toHaveLength(2);
  expect(response.headers.get("content-encoding")).toBeNull();expect(response.headers.get("server")).toBeNull();
  expect(response.headers.get("cache-control")).toBe("no-store");
});

test("redirects stay on the API path and private configuration never leaks on errors",async()=>{
  globalThis.fetch=async()=>new Response(null,{status:307,headers:{Location:"/auth/me/?x=1"}});
  const local=await proxyBackend(new Request("https://cv.example/api/auth/me"));
  expect(local.headers.get("location")).toBe("/api/auth/me/?x=1");
  for(const location of ["https://evil.example/steal","http://["]){
    globalThis.fetch=async()=>new Response(null,{status:307,headers:{Location:location}});
    expect((await proxyBackend(new Request("https://cv.example/api/auth/me"))).status).toBe(502);
  }
  globalThis.fetch=async()=>{throw Error("private backend credentials");};
  const failed=await proxyBackend(new Request("https://cv.example/api/health"));
  expect(failed.status).toBe(502);expect(await failed.text()).not.toContain("credentials");
  process.env.API_INTERNAL_URL="https://user:password@backend.internal/";
  const invalid=await proxyBackend(new Request("https://cv.example/api/health"));
  expect(invalid.status).toBe(503);expect(await invalid.text()).not.toContain("password");
});

test("cloud body limit rejects declared and undeclared oversized requests before forwarding",async()=>{
  process.env.VERCEL="1";let calls=0;
  globalThis.fetch=async()=>{calls++;return new Response(null,{status:204});};
  const headerVariants:HeadersInit[]=[{"Content-Length":"5000000"},{}];
  for(const headers of headerVariants){
    const result=await proxyBackend(new Request("https://cv.example/api/applications",{method:"POST",body:new Uint8Array(4_400_001),headers}));
    expect(result.status).toBe(413);
  }
  expect(calls).toBe(0);
});
