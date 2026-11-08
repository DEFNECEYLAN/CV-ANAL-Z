"use client";
import {useEffect,useState} from "react";
import {api} from "@/lib/api";
import {stageLabel,type ProcessEvent} from "@/lib/types";

const decisionLabels:Record<string,string>={undecided:"Karar verilmedi",advance:"İlerletme önerisi",hold:"Ek değerlendirme gerekli",reject:"Olumsuz değerlendirme"};
const date=(value:string)=>new Date(value).toLocaleString("tr-TR",{day:"2-digit",month:"long",year:"numeric",hour:"2-digit",minute:"2-digit",timeZone:"Europe/Bucharest"});

export function ProcessTimeline({applicationId,revision}:{applicationId:number;revision:number}) {
  const [result,setResult]=useState<{revision:number;items:ProcessEvent[];cursor:string|null}|null>(null);
  const [error,setError]=useState("");const [retry,setRetry]=useState(0);const [moreLoading,setMoreLoading]=useState(false);
  useEffect(()=>{let active=true;api.timeline(applicationId).then(page=>{if(active){setResult({revision,items:page.items,cursor:page.next_cursor});setError("");}}).catch((error:Error)=>{if(active)setError(error.message);});return()=>{active=false;};},[applicationId,revision,retry]);
  const current=result?.revision===revision?result:null;
  async function more(){if(!current?.cursor||moreLoading)return;setMoreLoading(true);setError("");try{const page=await api.timeline(applicationId,current.cursor);setResult(old=>old&&old.revision===revision?{...old,items:[...old.items,...page.items.filter(item=>!old.items.some(row=>row.kind===item.kind&&row.event_id===item.event_id))],cursor:page.next_cursor}:old);}catch(error){setError(error instanceof Error?error.message:"Geçmiş yüklenemedi.");}finally{setMoreLoading(false);}}
  return <section className="process-timeline" aria-label="Başvuru süreç geçmişi"><header><p className="eyebrow">SÜREÇ GEÇMİŞİ</p><h2>Başvurunun zaman çizelgesi</h2><p>Aşama değişiklikleri ve görüşme kayıtları, en yeni işlem üstte olacak şekilde gösterilir. Bu özellik öncesindeki aşama değişiklikleri için kayıt bulunmayabilir.</p></header>
    {!current&&!error&&<p role="status" className="text-sm text-muted mt-5">Süreç geçmişi yükleniyor…</p>}
    {current&&<ol>{current.items.map(event=><li key={`${event.kind}-${event.event_id}`} data-kind={event.kind}><span className="timeline-dot" aria-hidden/><div><div className="timeline-event-heading"><h3>{event.kind==="stage"?(event.to_stage==="geri_cekildi"?"Başvuru aday tarafından geri çekildi":"Aşama değiştirildi"):event.kind==="review"?"Görüşme değerlendirmesi":"Başvuru kaydı oluşturuldu"}</h3><time dateTime={event.created_at}>{date(event.created_at)} · Bükreş saati</time></div><p className="timeline-author">{event.author_name}</p>
      {event.kind==="stage"&&<><p className="timeline-stages">{stageLabel(event.from_stage)} <span aria-hidden>→</span> {stageLabel(event.to_stage)}</p><p className="timeline-reason">{event.reason}</p></>}
      {event.kind==="review"&&<><p className="timeline-decision">{decisionLabels[event.decision]||event.decision}</p><p className="timeline-reason">{event.note}</p><details><summary>Değerlendirme ayrıntıları</summary>{event.strengths&&<><h4>Güçlü yönler</h4><p>{event.strengths}</p></>}{event.verification&&<><h4>Doğrulanacak konular</h4><p>{event.verification}</p></>}{event.rationale&&<><h4>Karar gerekçesi</h4><p>{event.rationale}</p></>}{!event.strengths&&!event.verification&&!event.rationale&&<p>Ek değerlendirme alanı doldurulmamış.</p>}</details></>}
      {event.kind==="application"&&<p className="timeline-reason">Sistemdeki başvuru oluşturulma tarihi. Önceki aşamalar hakkında varsayım yapılmaz.</p>}
    </div></li>)}</ol>}
    {error&&<div role="alert" className="review-error"><p>{error}</p><button type="button" className="underline" onClick={()=>current?.cursor?void more():setRetry(value=>value+1)}>Yeniden dene</button></div>}
    {current?.cursor&&<button type="button" disabled={moreLoading} className="review-more" onClick={()=>void more()}>{moreLoading?"Yükleniyor…":"Daha eski işlemleri göster"}</button>}
  </section>;
}
