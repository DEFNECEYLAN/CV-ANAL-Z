"use client";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {useEffect,useRef,useState} from "react";
import {api,ApiError} from "@/lib/api";
import type {CandidateApplicationPage} from "@/lib/types";
import {candidateStages,candidateStage,candidateStageHint,candidateDate} from "@/lib/candidate-status";
import {CandidateExamLink} from "@/components/CandidateExamLink";
import "./applications.css";

export default function MyApplications(){
 const router=useRouter();
 const [filter,setFilter]=useState("");
 const [revision,setRevision]=useState(0);
 const key=`${revision}:${filter}`;
 const [result,setResult]=useState<{key:string;filter:string;page:CandidateApplicationPage}|null>(null);
 const [settled,setSettled]=useState<{key:string;error:string}|null>(null);
 const [pagination,setPagination]=useState<{key:string;pending:boolean;error:string}|null>(null);
 const moreLocks=useRef(new Set<string>());
 useEffect(()=>{
  let active=true;
  api.myApplications(filter).then(page=>{
   if(active){setResult({key,filter,page});setSettled({key,error:""});}
  }).catch((e:Error)=>{
   if(!active)return;
   if(e instanceof ApiError&&e.status===401)router.replace("/giris");
   else setSettled({key,error:e.message});
  });
  return()=>{active=false;};
 },[filter,key,router]);
 const loading=settled?.key!==key;
 const error=settled?.key===key?settled.error:"";
 const current=result?.filter===filter?result.page:null;
 const more=pagination?.key===key&&pagination.pending;
 const moreError=pagination?.key===key?pagination.error:"";
 function changeFilter(value:string){setFilter(value);setRevision(value=>value+1);}
 async function older(){
  if(!current?.next_cursor||loading||error||moreLocks.current.has(key))return;
  moreLocks.current.add(key);setPagination({key,pending:true,error:""});
  try{
   const page=await api.myApplications(filter,current.next_cursor);
   setResult(old=>old?.key===key?{...old,page:{...page,items:[...old.page.items,...page.items.filter(item=>!old.page.items.some(row=>row.id===item.id))]}}:old);
   setPagination({key,pending:false,error:""});
  }catch(e){setPagination({key,pending:false,error:e instanceof Error?e.message:"Önceki başvurular yüklenemedi."});}
  finally{moreLocks.current.delete(key);}
 }
 return <div className="candidate-applications applications-reviewed">
  <header className="candidate-page-heading"><p className="eyebrow">ADAY ÇALIŞMA ALANI</p><h1>Başvurularım</h1><p>Başvurunuz hangi aşamada? Güncel durumunu kontrol edin, ilgili değerlendirmeyi veya ayrıntıları açın.</p></header>
  <nav className="flow-resources" aria-label="Başvuru araçları"><Link href="/aday/mulakatlar">Mülakatlarım</Link><Link href="/aday/taslaklar">Başvuru taslaklarım ↗</Link><Link href="/aday/ozet">Özetim</Link></nav>
  <div className="candidate-list-toolbar"><label htmlFor="candidate-stage-filter">Başvuru durumu<select id="candidate-stage-filter" value={filter} onChange={e=>changeFilter(e.target.value)}><option value="">Tüm başvurular</option>{candidateStages.map(stage=><option key={stage.value} value={stage.value}>{stage.label}</option>)}</select></label><button type="button" className="review-more" disabled={loading||more} onClick={()=>setRevision(value=>value+1)}>Durumları yenile</button></div>
  {error&&<div role="alert" className="candidate-message"><p>{error}</p>{current&&<p>Son yüklenen liste gösteriliyor. Durumlar güncel olmayabilir.</p>}<button type="button" onClick={()=>setRevision(value=>value+1)}>Yeniden dene</button></div>}
  <p role="status" className="applications-list-status">{loading?"Başvurularınız yükleniyor…":current?`${current.items.length} başvuru gösteriliyor · En yeni başvuru önce`:""}</p>
  {!loading&&!error&&current?.items.length===0&&<div className="candidate-empty"><h2>{filter?"Bu aşamada başvurunuz bulunmuyor.":"Henüz bir başvurunuz yok."}</h2><p>{filter?"Diğer aşamalardaki başvurularınızı görmek için filtreyi kaldırın.":"Pozisyon seçip CV analizinizi inceledikten sonra başvurunuzu gönderebilirsiniz."}</p>{filter?<button type="button" className="portal-button small" onClick={()=>changeFilter("")}>Tüm başvuruları göster</button>:<Link href="/aday" className="portal-button small">Pozisyonları inceleyin <span aria-hidden>↗</span></Link>}</div>}
  <div className="candidate-application-list" aria-label="Başvuru listesi" aria-busy={loading}>{current?.items.map(application=><article key={application.id} aria-labelledby={`application-title-${application.id}`}>
   <header><div><p className="eyebrow">BAŞVURU #{application.id}</p><h2 id={`application-title-${application.id}`}><Link href={`/aday/basvurular/${application.id}`}>{application.job_title}</Link></h2><time dateTime={application.created_at}>Başvuru: {candidateDate(application.created_at)} · Türkiye saati</time></div><span className="candidate-stage-badge" data-stage={application.stage}>{candidateStage(application.stage)}</span></header>
   <div className="candidate-application-body"><div className="application-next-step"><h3>Başvurunuzda sıradaki adım</h3><p>{candidateStageHint(application.stage)}</p>{application.exam_id!=null&&<CandidateExamLink application={application}/>}</div><div className="application-saved-score"><p className="candidate-score-label">Kaydedilen CV uyumu</p><p className="candidate-score">{application.score}<span> / 100</span></p><p className="application-score-help">CV metni ile ilan koşullarının eşleşmesi.</p></div></div>
   {application.job_status!=="published"&&<p className="candidate-closed-note">İlan yeni başvuruya kapalı. Mevcut başvurunuzun durumu yukarıda gösteriliyor.</p>}
   <Link href={`/aday/basvurular/${application.id}`} className="candidate-detail-link">Başvuru ve analiz ayrıntıları <span aria-hidden>↗</span></Link>
  </article>)}</div>
  {moreError&&<div role="alert" className="candidate-message"><p>{moreError}</p><button type="button" disabled={more||loading} onClick={()=>void older()}>Önceki başvuruları yeniden yükle</button></div>}
  {current?.next_cursor&&<button type="button" className="review-more applications-load-more" disabled={more||loading||!!error} onClick={()=>void older()}>{more?"Yükleniyor…":"Önceki başvuruları göster"}</button>}
 </div>;
}
