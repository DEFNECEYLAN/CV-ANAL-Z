// Browser memory only: never serialize API responses or share them on the server.
type Entry = {value:unknown; storedAt:number; generation:number};
const entries = new Map<string,Entry>();
const MAX_ENTRIES = 32;
let owner:string|null = null;
let verifiedAt = 0;
let generation = 0;
let authGeneration = 0;
let writes = 0;
let listening = false;
const INVALIDATION_KEY = "cvdojo:read-invalidation";
export const SESSION_RECHECK = "cvdojo:session-recheck";

export function cachePolicy(path:string):number {
  if(path==="/jobs")return 30_000;
  if(["/recruiter/jobs","/applications","/stats","/candidate/cvs","/candidate/profile"].includes(path))return 15_000;
  if(/^\/candidate\/applications\?(?:stage=[^&]+)?$/.test(path))return 15_000;
  if(path==="/candidate/interviews?view=upcoming&offset=0")return 15_000;
  return 0; // Auth, notifications, forms, exam papers/answers and details stay live.
}

function allowed(path:string){
  return typeof window!=="undefined"&&writes===0&&cachePolicy(path)>0&&
    (path==="/jobs"||(owner!==null&&Date.now()-verifiedAt<60_000));
}

export function invalidateReads(){generation++;entries.clear();}

function broadcast(sessionChanged:boolean){
  try{localStorage.setItem(INVALIDATION_KEY,JSON.stringify({id:crypto.randomUUID(),sessionChanged}));}catch{/* Storage is optional; no API data is persisted. */}
}

export function watchReadCache(){
  if(typeof window==="undefined"||listening||!window.addEventListener)return;
  listening=true;
  window.addEventListener("storage",event=>{
    if(event.key!==INVALIDATION_KEY)return;
    invalidateReads();
    try{
      if(JSON.parse(event.newValue||"{}").sessionChanged){
        forgetReadOwner();window.dispatchEvent(new CustomEvent(SESSION_RECHECK,{detail:{hide:true}}));
      }
    }catch{/* An invalidation message contains no account or API data. */}
  });
  const resume=()=>{invalidateReads();window.dispatchEvent(new Event(SESSION_RECHECK));};
  window.addEventListener("focus",resume);
  window.addEventListener("pageshow",event=>{if(event.persisted)resume();});
}

export function confirmReadOwner(session:{email:string;role:string}){
  if(typeof window==="undefined")return;
  const next=JSON.stringify([session.email,session.role]);
  if(next!==owner)invalidateReads();
  owner=next;verifiedAt=Date.now();
}
export function readOwnerNeedsCheck(){return owner===null||Date.now()-verifiedAt>=45_000;}

export function forgetReadOwner(){owner=null;verifiedAt=0;authGeneration++;invalidateReads();}

export function beginWrite(){writes++;invalidateReads();}
export function endWrite(sessionChanged=false){writes--;invalidateReads();broadcast(sessionChanged);}
export function readGeneration(){return generation;}
export function readAuthGeneration(){return authGeneration;}

export function cachedRead<T>(path:string,stale=false):T|undefined {
  if(!allowed(path))return undefined;
  const entry=entries.get(path);
  if(!entry||entry.generation!==generation||Date.now()-entry.storedAt> (stale?60_000:cachePolicy(path)))return undefined;
  return structuredClone(entry.value) as T;
}

export function storeRead(path:string,value:unknown,started:number){
  if(!allowed(path)||started!==generation)return;
  entries.delete(path);
  entries.set(path,{value:structuredClone(value),storedAt:Date.now(),generation});
  while(entries.size>MAX_ENTRIES)entries.delete(entries.keys().next().value!);
}

export function dropRead(path:string){entries.delete(path);}
