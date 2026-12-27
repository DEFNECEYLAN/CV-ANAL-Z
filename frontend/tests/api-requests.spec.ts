import {test,expect} from "@playwright/test";
import {api,apiSnapshot,refreshReads} from "../src/lib/api";
import {confirmReadOwner,forgetReadOwner} from "../src/lib/read-cache";

const originalFetch=globalThis.fetch;
const originalNow=Date.now;
let windowDescriptor:PropertyDescriptor|undefined;
test.beforeEach(()=>{
  windowDescriptor=Object.getOwnPropertyDescriptor(globalThis,"window");
  Object.defineProperty(globalThis,"window",{configurable:true,value:{}});
  refreshReads();forgetReadOwner();
});
test.afterEach(()=>{
  globalThis.fetch=originalFetch;
  Date.now=originalNow;
  refreshReads();forgetReadOwner();
  if(windowDescriptor)Object.defineProperty(globalThis,"window",windowDescriptor);else Reflect.deleteProperty(globalThis,"window");
});

test("simultaneous reads share a request, recent visits reuse it, explicit refresh fetches",async()=>{
  const pending:((value:Response)=>void)[]=[];let calls=0;
  globalThis.fetch=()=>{calls++;return new Promise<Response>(resolve=>pending.push(resolve));};
  const first=api.jobs(),second=api.jobs();expect(calls).toBe(1);
  pending.shift()!(Response.json([]));await Promise.all([first,second]);
  await api.jobs();expect(calls).toBe(1);
  const later=api.jobs({fresh:true});expect(calls).toBe(2);pending.shift()!(Response.json([]));await later;
});

test("private lists require a server-verified owner and never cross accounts",async()=>{
  let calls=0;
  globalThis.fetch=async()=>{calls++;return Response.json({items:[{id:calls}]});};
  await api.myCVs();await api.myCVs();expect(calls).toBe(2);
  confirmReadOwner({email:"one@example.com",role:"candidate"});
  await api.myCVs();await api.myCVs();expect(calls).toBe(3);
  confirmReadOwner({email:"two@example.com",role:"candidate"});
  expect(apiSnapshot("/candidate/cvs")).toBeUndefined();
  await api.myCVs();expect(calls).toBe(4);
  forgetReadOwner();expect(apiSnapshot("/candidate/cvs")).toBeUndefined();
});

test("simultaneous forced refreshes combine without falling back to an older normal read",async()=>{
  const pending:((value:Response)=>void)[]=[];let calls=0;
  globalThis.fetch=()=>{calls++;return new Promise<Response>(resolve=>pending.push(resolve));};
  const older=api.jobs(),fresh=api.jobs({fresh:true}),duplicate=api.jobs({fresh:true});
  expect(calls).toBe(2);
  pending[1](Response.json([{id:2}]));await Promise.all([fresh,duplicate]);
  pending[0](Response.json([{id:1}]));await older;
  expect((await api.jobs())[0].id).toBe(2);
});

test("public TTL expires and snapshots are independent copies with a bounded stale lifetime",async()=>{
  let now=1_000,calls=0;Date.now=()=>now;
  globalThis.fetch=async()=>{calls++;return Response.json([{id:calls}]);};
  const first=await api.jobs();first[0].id=999;
  expect((await api.jobs())[0].id).toBe(1);expect(calls).toBe(1);
  now+=31_000;expect(apiSnapshot("/jobs")).toEqual([{id:1}]);
  expect((await api.jobs())[0].id).toBe(2);
  now+=61_000;expect(apiSnapshot("/jobs")).toBeUndefined();
});

test("auth, exam and notification reads always go to the server",async()=>{
  let calls=0;
  globalThis.fetch=async()=>{calls++;return Response.json({email:"one@example.com",role:"candidate"});};
  await api.me();await api.me();await api.exam(12);await api.exam(12);
  await api.notificationSummary();await api.notificationSummary();expect(calls).toBe(6);
});

test("failed mutations also invalidate cached data and clear reads made during a write",async()=>{
  let reads=0;let finish!:(value:Response)=>void;
  globalThis.fetch=(_input,init)=>init?.method==="POST"?new Promise<Response>(resolve=>{finish=resolve;}):Promise.resolve(Response.json([{id:++reads}]));
  await api.jobs();
  const write=api.requestPasswordReset("test@example.com");
  await api.jobs();expect(reads).toBe(2);
  finish(Response.json({detail:"Try again"},{status:503}));await expect(write).rejects.toThrow();
  await api.jobs();expect(reads).toBe(3);
});

test("an obsolete in-flight response cannot repopulate the cache after a mutation",async()=>{
  const pending:((value:Response)=>void)[]=[];let calls=0;
  globalThis.fetch=(_input,init)=>init?.method==="POST"?Promise.resolve(Response.json({message:"ok"})):(calls++,new Promise<Response>(resolve=>pending.push(resolve)));
  const old=api.jobs();await api.requestPasswordReset("test@example.com");
  const fresh=api.jobs();pending[1](Response.json([{id:2}]));await fresh;
  pending[0](Response.json([{id:1}]));await old;
  expect((await api.jobs())[0].id).toBe(2);expect(calls).toBe(2);
});

test("authorization failures discard private snapshots",async()=>{
  confirmReadOwner({email:"one@example.com",role:"candidate"});
  globalThis.fetch=async()=>Response.json({items:[]});await api.myCVs();
  expect(apiSnapshot("/candidate/cvs")).toEqual({items:[]});
  globalThis.fetch=async()=>Response.json({detail:"Expired"},{status:401});
  await expect(api.me()).rejects.toThrow("Expired");expect(apiSnapshot("/candidate/cvs")).toBeUndefined();
});

test("an obsolete denial cannot clear a newly verified account's cache",async()=>{
  let deny!:(value:Response)=>void;
  confirmReadOwner({email:"old@example.com",role:"candidate"});
  globalThis.fetch=()=>new Promise<Response>(resolve=>{deny=resolve;});
  const obsolete=api.account();
  forgetReadOwner();confirmReadOwner({email:"new@example.com",role:"candidate"});
  globalThis.fetch=async()=>Response.json({items:[{id:2}]});await api.myCVs();
  deny(Response.json({detail:"Old session expired"},{status:401}));await expect(obsolete).rejects.toThrow();
  expect(apiSnapshot("/candidate/cvs")).toEqual({items:[{id:2}]});
});

test("a mutation forces a new read even if an older request is unfinished",async()=>{
  const pending:((value:Response)=>void)[]=[];let reads=0;
  globalThis.fetch=(_input,init)=>{
    if(init?.method==="POST")return Promise.resolve(Response.json({message:"ok"}));
    reads++;return new Promise<Response>(resolve=>pending.push(resolve));
  };
  const old=api.jobs();await api.requestPasswordReset("request-check@example.com");const fresh=api.jobs();expect(reads).toBe(2);
  pending.shift()!(Response.json([]));await old;
  const another=api.jobs();expect(reads).toBe(2);
  pending.shift()!(Response.json([]));await Promise.all([fresh,another]);
});
