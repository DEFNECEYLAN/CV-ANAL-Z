// Read the Vercel service binding inside the function, never at build time.
const forwardedRequestHeaders = ["accept", "content-type", "cookie", "origin", "x-cvdojo-request", "range", "if-range"];
const omittedResponseHeaders = new Set(["connection", "keep-alive", "transfer-encoding", "content-length", "content-encoding", "set-cookie", "server", "x-powered-by"]);
const MAX_BODY = 6 * 1024 * 1024;

function failure(message:string,status:number){return Response.json({detail:message},{status,headers:{"Cache-Control":"no-store"}});}

export async function proxyBackend(request:Request):Promise<Response>{
  const binding=process.env.API_INTERNAL_URL;
  if(!binding&&process.env.VERCEL==="1")return failure("API servis bağlantısı yapılandırılmamış.",503);
  let base:URL;
  try{base=new URL(binding||"http://127.0.0.1:8010/");if(!["http:","https:"].includes(base.protocol)||base.username||base.password||base.search||base.hash)throw Error();}
  catch{return failure("API servis bağlantısı geçersiz.",503);}
  const incoming=new URL(request.url);
  if(!/^\/api(?:\/|$)/.test(incoming.pathname))return failure("API adresi bulunamadı.",404);
  const prefix=base.pathname.replace(/\/$/,"");
  const target=new URL(base);
  target.pathname=prefix+"/"+incoming.pathname.replace(/^\/api\/?/,"");
  target.search=incoming.search;
  const headers=new Headers();
  // Never trust caller-supplied Host, forwarding headers or binding credentials.
  for(const name of forwardedRequestHeaders){const value=request.headers.get(name);if(value!==null)headers.set(name,value);}
  const limit=process.env.VERCEL==="1"?4_400_000:MAX_BODY;
  let body:Uint8Array|undefined;
  if(!["GET","HEAD"].includes(request.method)){
    const length=request.headers.get("content-length");
    if(length!==null&&(!/^\d+$/.test(length)||Number(length)>limit))return failure("İstek boyutu sınırı aşıldı.",413);
    const chunks:Uint8Array[]=[];let total=0;
    if(request.body){const reader=request.body.getReader();try{for(;;){const {value,done}=await reader.read();if(done)break;total+=value.byteLength;if(total>limit){await reader.cancel();return failure("İstek boyutu sınırı aşıldı.",413);}chunks.push(value);}}catch{return failure("İstek gövdesi okunamadı.",400);}finally{reader.releaseLock();}}
    body=new Uint8Array(total);let offset=0;for(const chunk of chunks){body.set(chunk,offset);offset+=chunk.byteLength;}
  }
  let upstream:Response;
  try{upstream=await fetch(target,{method:request.method,headers,body:body as BodyInit|undefined,cache:"no-store",redirect:"manual",signal:AbortSignal.any([request.signal,AbortSignal.timeout(55_000)])});}
  catch{return failure("API şu anda yanıt vermiyor. Lütfen yeniden deneyin.",502);}
  const resultHeaders=new Headers();
  upstream.headers.forEach((value,name)=>{if(!omittedResponseHeaders.has(name.toLowerCase()))resultHeaders.append(name,value);});
  for(const cookie of upstream.headers.getSetCookie())resultHeaders.append("Set-Cookie",cookie);
  resultHeaders.set("Cache-Control","no-store");
  const location=upstream.headers.get("location");
  if(location){
    try{
      const redirected=new URL(location,target);
      if(redirected.origin!==base.origin||!redirected.pathname.startsWith(prefix+"/"))throw Error();
      resultHeaders.set("Location","/api"+redirected.pathname.slice(prefix.length)+redirected.search+redirected.hash);
    }catch{
      await upstream.body?.cancel();
      return failure("API yönlendirmesi tamamlanamadı.",502);
    }
  }
  return new Response(request.method==="HEAD"||[204,304].includes(upstream.status)?null:upstream.body,{status:upstream.status,headers:resultHeaders});
}
