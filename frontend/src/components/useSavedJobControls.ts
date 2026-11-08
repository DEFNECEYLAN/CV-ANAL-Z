"use client";
import {useEffect,useRef,useState} from "react";
import {api} from "@/lib/api";

export function useSavedJobControls(){
 const [ids,setIds]=useState<Set<number>|null>(null);const [pendingJob,setPendingJob]=useState<number|null>(null);const [error,setError]=useState("");const [notice,setNotice]=useState("");const [retry,setRetry]=useState(0);const [loading,setLoading]=useState(true);const lock=useRef(false);
 useEffect(()=>{let active=true;api.savedJobIds().then(result=>{if(active){setIds(new Set(result.job_ids));setError("");}}).catch((e:Error)=>{if(active){setIds(null);setError(e.message);}}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[retry]);
 function reload(){setLoading(true);setRetry(value=>value+1);}
 async function toggle(jobId:number){if(!ids||loading||lock.current)return;lock.current=true;setPendingJob(jobId);setError("");setNotice("");const exists=ids.has(jobId);try{if(exists)await api.unsaveJob(jobId);else await api.saveJob(jobId);setIds(current=>{const next=new Set(current);if(exists)next.delete(jobId);else next.add(jobId);return next;});setNotice(exists?"İlan takip listenizden kaldırıldı.":"İlan takip listenize eklendi. Başvuru oluşturulmadı.");}catch(e){setError(e instanceof Error?e.message:"İlan kaydı değiştirilemedi.");}finally{lock.current=false;setPendingJob(null);}}
 return {ids,pendingJob,error,notice,loading,reload,toggle};
}
