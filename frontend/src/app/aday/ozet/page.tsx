"use client";

import Link from "next/link";
import {useWorkspaceSession} from "@/components/WorkspaceSession";
import {useCallback,useEffect,useState,type ReactNode} from "react";
import {useRouter} from "next/navigation";
import {api,ApiError,apiSnapshot,refreshReads} from "@/lib/api";
import {candidateStage} from "@/lib/candidate-status";
import {PositionIcon} from "@/components/PositionIcon";
import "./summary.css";
import {CANDIDATE_SUMMARY_REFRESH} from "@/lib/workspace-events";

const loadInterviews=()=>api.interviewAgenda("upcoming",0,{fresh:true});
const loadApplications=()=>api.myApplications();
const loadNotifications=()=>api.notifications();

function useSummaryResource<T>(load:()=>Promise<T>,revision:number,path?:string,live=false){
  const router=useRouter();
  const [result,setResult]=useState<{revision:number;data:T|null;error:string|null}|null>(()=>{const data=path?apiSnapshot<T>(path):undefined;return data===undefined?null:{revision,data,error:null};});
  useEffect(()=>{
    let active=true,inFlight=false;
    const run=(background=false)=>{
    if(inFlight||(background&&document.visibilityState!=="visible"))return;
    inFlight=true;
    void load().then(data=>{if(active)setResult({revision,data,error:null});}).catch((error:Error)=>{
      if(!active)return;
      if(error instanceof ApiError&&error.status===401){router.replace("/giris");return;}
      if(!background)setResult({revision,data:null,error:error.message||"Bilgiler şu anda alınamıyor."});
    }).finally(()=>{inFlight=false;});
    };
    run();if(!live)return()=>{active=false;};
    const refresh=()=>run(true),timer=setInterval(refresh,8000);
    window.addEventListener("focus",refresh);document.addEventListener("visibilitychange",refresh);
    return()=>{active=false;clearInterval(timer);window.removeEventListener("focus",refresh);document.removeEventListener("visibilitychange",refresh);};
  },[load,revision,router,live]);
  const current=result?.revision===revision?result:null;
  return {data:current?.data??null,error:current?.error??null,loading:current===null};
}

function summaryDate(value:string){
  const date=new Date(/(?:Z|[+-]\d{2}:\d{2})$/.test(value)?value:`${value}Z`);
  return Number.isNaN(date.getTime())?"Tarih bilgisi yok":new Intl.DateTimeFormat("tr-TR",{dateStyle:"medium",timeStyle:"short",timeZone:"Europe/Istanbul"}).format(date);
}

function PanelState({loading,error,onRetry,children}:{loading:boolean;error:string|null;onRetry:()=>void;children:ReactNode}){
  if(error)return <div className="summary-error" role="alert"><p>{error}</p><button type="button" onClick={onRetry}>Yeniden dene</button></div>;
  if(loading)return <div className="summary-loading" role="status"><span aria-hidden="true"/><span aria-hidden="true"/><span className="sr-only">Bilgiler yükleniyor…</span></div>;
  return children;
}

export default function CandidateSummary(){
  const session=useWorkspaceSession();
  const [revision,setRevision]=useState(0);
  const interviews=useSummaryResource(loadInterviews,revision,"/candidate/interviews?view=upcoming&offset=0",true);
  const applications=useSummaryResource(loadApplications,revision,"/candidate/applications?");
  const notifications=useSummaryResource(loadNotifications,revision);
  const cvs=useSummaryResource(api.myCVs,revision,"/candidate/cvs");
  const profile=useSummaryResource(api.myProfile,revision,"/candidate/profile");
  const refreshing=[interviews,applications,notifications,cvs,profile].some(resource=>resource.loading);
  const refresh=useCallback(()=>{refreshReads();setRevision(value=>value+1);},[]);
  useEffect(()=>{const reload=()=>{if(!refreshing)refresh();};window.addEventListener(CANDIDATE_SUMMARY_REFRESH,reload);return()=>window.removeEventListener(CANDIDATE_SUMMARY_REFRESH,reload);},[refresh,refreshing]);
  const nextInterview=interviews.data?.items[0];
  const showInterview=interviews.loading||!!interviews.error||!!nextInterview;
  const preparation=[
    {title:"Başvuru için CV",done:cvs.data?cvs.data.items.length>0:null,loading:cvs.loading,error:cvs.error,href:"/aday/cvler",action:"CV kütüphanesini aç",hint:"Başvuruda kullanacağınız özgeçmişi kaydedin."},
    {title:"Mesleki başlık",done:profile.data?Boolean(profile.data.headline.trim()):null,loading:profile.loading,error:profile.error,href:"/aday/profil",action:"Mesleki başlığı düzenle",hint:"Hedefinizi ve uzmanlığınızı belirtin."},
    {title:"Hakkınızda",done:profile.data?Boolean(profile.data.summary.trim()):null,loading:profile.loading,error:profile.error,href:"/aday/profil",action:"Profil açıklamasını düzenle",hint:"Deneyiminizi kendi sözlerinizle anlatın."},
  ];
  const complete=preparation.filter(item=>item.done===true).length;
  return <div className="candidate-summary summary-simplified">
    <header className="summary-heading"><div><p className="eyebrow">ADAY ÇALIŞMA ALANI / ÖZET</p><h1>{`Merhaba, ${session.name.trim().split(/\s+/)[0]}.`}</h1><p>Bir pozisyon seçin, CV’nizi değerlendirin ve sonraki adımınıza karar verin.</p></div><Link className="portal-button small summary-main-action" href="/aday">Pozisyonları incele <span aria-hidden="true">↗</span></Link></header>
    <ol className="summary-three-phases" aria-label="Başvurunuz için üç adım"><li><span>01</span>Pozisyonunu seç</li><li><span>02</span>CV’ni yükle veya seç</li><li><span>03</span>Sonucunu gör</li></ol>
    <div className="summary-toolbar"><h2>Güncel işlemleriniz</h2><button type="button" onClick={refresh} disabled={refreshing}><PositionIcon kind="refresh"/>{refreshing?"Güncelleniyor…":"Özeti yenile"}</button></div>
    {showInterview?<div className="summary-focus-grid">
      {showInterview&&<section className="summary-focus" aria-labelledby="summary-interview"><div className="summary-focus-label"><PositionIcon kind="clock"/><h3 id="summary-interview">Sıradaki görüşme</h3></div><PanelState {...interviews} onRetry={refresh}>{nextInterview&&<><p className="summary-focus-title">{nextInterview.job_title}</p><time dateTime={nextInterview.starts_at} className="summary-interview-time">{summaryDate(nextInterview.starts_at)}</time><p>{nextInterview.title} · {nextInterview.kind==="online"?"Çevrim içi":nextInterview.kind==="phone"?"Telefon":"Yüz yüze"}</p><Link href={`/aday/basvurular/${nextInterview.application_id}#mulakatlar`}>Görüşme bilgilerini incele <span aria-hidden="true">↗</span></Link></>}</PanelState></section>}
    </div>:<p className="summary-quiet-status" role="status">Şu anda yaklaşan görüşmeniz yok. Başvuru durumlarınızı aşağıdan takip edebilirsiniz.</p>}
    <section className="summary-panel summary-recent-applications" aria-labelledby="summary-applications"><header><div><h2 id="summary-applications">Son başvurularınız</h2></div><Link href="/aday/basvurular">Tüm başvurular ↗</Link></header><PanelState {...applications} onRetry={refresh}>{applications.data?.items.length?<ul className="summary-application-list">{applications.data.items.slice(0,3).map(item=><li key={item.id}><div><Link href={`/aday/basvurular/${item.id}`}>{item.job_title}</Link><p>Başvuru: <time dateTime={item.created_at}>{summaryDate(item.created_at)}</time></p></div><span className="candidate-stage-badge" data-stage={item.stage}>{candidateStage(item.stage)}</span></li>)}</ul>:<div className="summary-empty"><h3>İlk başvurunuzla başlayın.</h3><p>Yukarıdaki pozisyonları incele düğmesiyle başlayabilirsiniz.</p></div>}</PanelState></section>
    <details className="summary-secondary"><summary>Bildirimler ve hazırlık bilgileri{notifications.data&&notifications.data.unread_count>0&&<span> · {notifications.data.unread_count} okunmamış bildirim</span>}</summary>
      <div className="summary-content-grid"><div className="summary-main-column"><section className="summary-panel" aria-labelledby="summary-notifications"><header><div><h2 id="summary-notifications">Son bildirimler</h2></div><Link href="/aday/bildirimler">Tüm bildirimler ↗</Link></header><PanelState {...notifications} onRetry={refresh}>{notifications.data?.items.length?<ul className="summary-notification-list">{notifications.data.items.slice(0,3).map(item=><li key={item.id} data-unread={!item.read_at}><span className="summary-notification-dot" aria-hidden="true"/><div><Link href={item.href}>{item.title}</Link><p>{item.body}</p><time dateTime={item.created_at}>{summaryDate(item.created_at)}</time></div><span className="sr-only">{item.read_at?"Okundu":"Okunmadı"}</span></li>)}</ul>:<div className="summary-empty"><p>Henüz bir bildirim yok.</p></div>}</PanelState></section>
</div>
      <aside className="summary-preparation" aria-labelledby="summary-preparation-heading"><h2 id="summary-preparation-heading">Profiliniz ve CV’niz</h2><p className="summary-preparation-count">{preparation.every(item=>item.done!==null)?`${complete} / 3 hazırlık adımı tamam`:preparation.some(item=>item.error)?"Bazı hazırlık bilgileri alınamadı.":"Hazırlık bilgileriniz kontrol ediliyor."}</p><ul>{preparation.map(item=><li key={item.title} data-complete={item.done===true}><div><h3>{item.title}</h3><span>{item.error?"Kontrol edilemedi":item.loading?"Yükleniyor…":item.done?"Tamam":"Eklenecek"}</span></div><p>{item.error?"Bilgi alınamadı. Özeti yenileyerek tekrar deneyin.":item.hint}</p><Link href={item.href}>{item.action} ↗</Link></li>)}</ul><Link className="summary-analysis-link" href="/aday/analiz">CV’nizi başvurmadan inceleyin ↗</Link></aside></div>
    </details>
    <p className="summary-timezone">Tüm saatler Türkiye saatine göre gösterilir.</p>
  </div>;
}
