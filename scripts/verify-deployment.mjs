import {setTimeout as delay} from "node:timers/promises";

const base=new URL(process.argv[2]||"https://cv-anal-z.vercel.app");
if(base.protocol!=="https:")throw Error("An HTTPS deployment URL is required.");

async function verify(){
  for(const [path,status] of [["/",200],["/giris",200],["/api/health",200],["/api/jobs",200],["/api/auth/me",401]]){
    const response=await fetch(new URL(path,base),{signal:AbortSignal.timeout(30_000),redirect:"error",cache:"no-store"});
    if(response.status!==status)throw Error(`${path}: expected ${status}, received ${response.status}`);
    if(path==="/api/health"){
      if((await response.json()).status!=="ok")throw Error("API health response is invalid.");
    }else if(path==="/api/jobs"){
      if(!Array.isArray(await response.json()))throw Error("Job list is invalid.");
    }else await response.body?.cancel();
    if(path.startsWith("/api/")&&response.headers.get("cache-control")!=="no-store")throw Error("API caching must be disabled.");
    console.log(`${path}: OK (${status})`);
  }
}

for(let attempt=1;attempt<=3;attempt++){
  try{await verify();break;}
  catch(error){if(attempt===3)throw error;console.log(`Deployment check retry ${attempt}/3`);await delay(3000);}
}
