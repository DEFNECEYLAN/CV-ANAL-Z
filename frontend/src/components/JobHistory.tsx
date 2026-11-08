"use client";
import {useEffect,useState} from "react";
import {api} from "@/lib/api";
import type {JobHistoryPage} from "@/lib/types";
const fields={title:"Başlık",department:"Departman",level:"Seviye",location:"Konum",description:"İlan metni",skills:"Yetkinlikler",status:"Durum"};
const statuses:Record<string,string>={draft:"Taslak",published:"Yayında",closed:"Kapalı"};
const value=(key:string,item:unknown)=>item===undefined?"—":Array.isArray(item)?item.join(", "):key==="status"?statuses[String(item)]||String(item):String(item);
export function JobHistory({jobId}:{jobId:number}) {
 const [page,setPage]=useState<JobHistoryPage|null>(null);const [error,setError]=useState("");const [more,setMore]=useState(false);const [retry,setRetry]=useState(0);
 useEffect(()=>{let active=true;api.jobHistory(jobId).then(result=>{if(active){setPage(result);setError("");}}).catch((e:Error)=>{if(active)setError(e.message);});return()=>{active=false;};},[jobId,retry]);
 async function older(){if(!page?.next_cursor||more)return;setMore(true);try{const result=await api.jobHistory(jobId,page.next_cursor);setPage(old=>old?{...result,items:[...old.items,...result.items.filter(item=>!old.items.some(r=>r.id===item.id))]}:result);setError("");}catch(e){setError(e instanceof Error?e.message:"Geçmiş yüklenemedi.");}finally{setMore(false);}}
 return <section className="job-history" aria-label="İlan değişiklik geçmişi"><h3>Değişiklik geçmişi</h3>{!page&&!error&&<p role="status">Geçmiş yükleniyor…</p>}<ol>{page?.items.map(item=><li key={item.id}><div><strong>Sürüm {item.version}</strong><span>{item.author_name} · {new Date(item.created_at).toLocaleString("tr-TR",{timeZone:"Europe/Bucharest"})}</span></div><p>{item.reason}</p><details><summary>Değişen alanları göster</summary><dl>{(Object.keys(fields) as (keyof typeof fields)[]).filter(key=>JSON.stringify(item.before[key])!==JSON.stringify(item.after[key])).map(key=><div key={key}><dt>{fields[key]}</dt><dd><span>Önce: {value(key,item.before[key])}</span><span>Sonra: {value(key,item.after[key])}</span></dd></div>)}</dl></details></li>)}</ol>{error&&<p role="alert">{error} <button type="button" onClick={()=>page?.next_cursor?void older():setRetry(v=>v+1)}>Yeniden dene</button></p>}{page?.next_cursor&&<button type="button" className="review-more" disabled={more} onClick={()=>void older()}>{more?"Yükleniyor…":"Önceki değişiklikleri göster"}</button>}</section>;
}
