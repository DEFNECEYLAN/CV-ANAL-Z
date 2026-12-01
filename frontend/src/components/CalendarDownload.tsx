"use client";
import {useState} from "react";
export function CalendarDownload({applicationId,interviewId,cancelled=false}:{applicationId:number;interviewId:number;cancelled?:boolean}){
  const [busy,setBusy]=useState(false);const [error,setError]=useState("");
  async function download(){setBusy(true);setError("");try{const response=await fetch(`/api/applications/${applicationId}/interviews/${interviewId}/calendar`,{credentials:"same-origin",headers:{"X-CVDoJo-Request":"1"},cache:"no-store"});if(!response.ok)throw Error("Takvim kaydı indirilemedi. Yeniden deneyin.");const blob=await response.blob();const url=URL.createObjectURL(blob);const link=document.createElement("a");link.href=url;link.download=`gorusme-${interviewId}.ics`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){setError(e instanceof Error?e.message:"Takvim kaydı indirilemedi.");}finally{setBusy(false);}}
  return <><button type="button" onClick={()=>void download()} disabled={busy}>{busy?"İndiriliyor…":cancelled?"İptali takvime aktar (.ics)":"Takvime ekle (.ics)"}</button>{error&&<p role="alert">{error}</p>}</>;
}
