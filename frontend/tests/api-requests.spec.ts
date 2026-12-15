import {test,expect} from "@playwright/test";
import {api} from "../src/lib/api";

const originalFetch=globalThis.fetch;
let windowDescriptor:PropertyDescriptor|undefined;
test.beforeEach(()=>{
  windowDescriptor=Object.getOwnPropertyDescriptor(globalThis,"window");
  Object.defineProperty(globalThis,"window",{configurable:true,value:{}});
});
test.afterEach(()=>{
  globalThis.fetch=originalFetch;
  if(windowDescriptor)Object.defineProperty(globalThis,"window",windowDescriptor);else Reflect.deleteProperty(globalThis,"window");
});

test("simultaneous reads share a request but a later visit fetches fresh data",async()=>{
  const pending:((value:Response)=>void)[]=[];let calls=0;
  globalThis.fetch=()=>{calls++;return new Promise<Response>(resolve=>pending.push(resolve));};
  const first=api.jobs(),second=api.jobs();expect(calls).toBe(1);
  pending.shift()!(Response.json([]));await Promise.all([first,second]);
  const later=api.jobs();expect(calls).toBe(2);pending.shift()!(Response.json([]));await later;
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
