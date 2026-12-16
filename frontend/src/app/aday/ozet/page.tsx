"use client";

import Link from "next/link";
import {useWorkspaceSession} from "@/components/WorkspaceSession";
import {useCallback,useEffect,useState,type ReactNode} from "react";
import {useRouter} from "next/navigation";
import {api,ApiError} from "@/lib/api";
import {candidateStage} from "@/lib/candidate-status";
import {PositionIcon} from "@/components/PositionIcon";
import "./summary.css";
import {CANDIDATE_SUMMARY_REFRESH} from "@/lib/workspace-events";

const loadInterviews=()=>api.interviewAgenda("upcoming");
const loadApplications=()=>api.myApplications();
const loadNotifications=()=>api.notifications();

function useSummaryResource<T>(load:()=>Promise<T>,revision:number){
  const router=useRouter();
  const [result,setResult]=useState<{revision:number;data:T|null;error:string|null}|null>(null);
  useEffect(()=>{
    let active=true;
    load().then(data=>{if(active)setResult({revision,data,error:null});}).catch((error:Error)=>{
      if(!active)return;
      if(error instanceof ApiError&&error.status===401){router.replace("/giris");return;}
      setResult({revision,data:null,error:error.message||"Bilgiler şu anda alınamıyor."});
    });
    return()=>{active=false;};
  },[load,revision,router]);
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
  const loadExams=useCallback(()=>api.examsFor(session.email),[session.email]);
  const [revision,setRevision]=useState(0);
  const interviews=useSummaryResource(loadInterviews,revision);
  const exams=useSummaryResource(loadExams,revision);
  const applications=useSummaryResource(loadApplications,revision);
  const notifications=useSummaryResource(loadNotifications,revision);
  const cvs=useSummaryResource(api.myCVs,revision);
  const profile=useSummaryResource(api.myProfile,revision);
  const refreshing=[interviews,exams,applications,notifications,cvs,profile].some(resource=>resource.loading);
  const refresh=useCallback(()=>setRevision(value=>value+1),[]);
  useEffect(()=>{const reload=()=>{if(!refreshing)refresh();};window.addEventListener(CANDIDATE_SUMMARY_REFRESH,reload);return()=>window.removeEventListener(CANDIDATE_SUMMARY_REFRESH,reload);},[refresh,refreshing]);
  const nextInterview=interviews.data?.items[0];
  const activeExams=exams.data?.filter(exam=>exam.status==="started"||exam.status==="ready").sort((a,b)=>Number(b.status==="started")-Number(a.status==="started")||b.id-a.id)??[];
  const nextExam=activeExams[0];
  const latest=notifications.data?.items[0];
  const preparation=[
    {title:"Başvuru için CV",done:cvs.data?cvs.data.items.length>0:null,loading:cvs.loading,error:cvs.error,href:"/aday/cvler",action:"CV kütüphanesini aç",hint:"Kullanmak istediğiniz özgeçmişi kaydedin."},
    {title:"Mesleki başlık",done:profile.data?Boolean(profile.data.headline.trim()):null,loading:profile.loading,error:profile.error,href:"/aday/profil",action:"Mesleki başlığı düzenle",hint:"Hedefinizi ve uzmanlığınızı kısaca belirtin."},
    {title:"Hakkınızda",done:profile.data?Boolean(profile.data.summary.trim()):null,loading:profile.loading,error:profile.error,href:"/aday/profil",action:"Profil açıklamasını düzenle",hint:"Deneyiminizi kendi sözlerinizle anlatın."},
  ];
  const complete=preparation.filter(item=>item.done===true).length;
  return <div className="candidate-summary">
    <header className="summary-heading"><div><p className="eyebrow">ADAY ÇALIŞMA ALANI / ÖZET</p><h1>{`Merhaba, ${session.name.trim().split(/\s+/)[0]}.`}</h1><p>Görüşmeleriniz, değerlendirmeleriniz ve başvurularınızın son durumu bir arada.</p></div><Link className="portal-button small" href="/aday">Pozisyonları keşfet <span aria-hidden="true">↗</span></Link></header>
    <div className="summary-toolbar"><h2>Bir sonraki adımınız</h2><button type="button" onClick={refresh} disabled={refreshing}><PositionIcon kind="refresh"/>{refreshing?"Güncelleniyor…":"Özeti yenile"}</button></div>
    <div className="summary-focus-grid">
      <section className="summary-focus" aria-labelledby="summary-interview"><div className="summary-focus-label"><PositionIcon kind="clock"/><h3 id="summary-interview">Sıradaki görüşme</h3></div><PanelState {...interviews} onRetry={refresh}>{nextInterview?<><p className="summary-focus-title">{nextInterview.job_title}</p><time dateTime={nextInterview.starts_at} className="summary-interview-time">{summaryDate(nextInterview.starts_at)}</time><p>{nextInterview.title} · {nextInterview.kind==="online"?"Çevrim içi":nextInterview.kind==="phone"?"Telefon":"Yüz yüze"}</p><Link href={`/aday/basvurular/${nextInterview.application_id}#mulakatlar`}>Görüşme bilgilerini incele <span aria-hidden="true">↗</span></Link></>:<><p className="summary-focus-title">Planlanmış görüşme yok.</p><p>İK ekibi görüşme planladığında tarih ve katılım bilgileri burada görünür.</p><Link href="/aday/mulakatlar">Görüşme takvimini aç <span aria-hidden="true">↗</span></Link></>}</PanelState></section>
      <section className="summary-focus" aria-labelledby="summary-exam"><div className="summary-focus-label"><PositionIcon kind="document"/><h3 id="summary-exam">Mesleki değerlendirme</h3></div><PanelState {...exams} onRetry={refresh}>{nextExam?<><p className="summary-focus-title">{nextExam.job_title}</p><p className="summary-accent">{nextExam.status==="started"?"Devam eden değerlendirme":"Başlamaya hazır"}</p><p>{activeExams.length} açık değerlendirme kaydınız var.</p><Link href={`/sinav/${nextExam.id}`}>{nextExam.status==="started"?"Değerlendirmeye dön":"Değerlendirmeyi incele"} <span aria-hidden="true">↗</span></Link></>:<><p className="summary-focus-title">Bekleyen değerlendirme yok.</p><p>Bir pozisyon için başlattığınız veya size atanan değerlendirmeler burada görünür.</p><Link href="/aday#degerlendirmeler">Değerlendirme kayıtlarını aç <span aria-hidden="true">↗</span></Link></>}</PanelState></section>
      <section className="summary-focus" aria-labelledby="summary-update"><div className="summary-focus-label"><PositionIcon kind="refresh"/><h3 id="summary-update">Son gelişme</h3></div><PanelState {...notifications} onRetry={refresh}>{latest?<><p className="summary-focus-title">{latest.title}</p><p className="summary-update-body">{latest.body}</p><time dateTime={latest.created_at}>{summaryDate(latest.created_at)}</time><Link href={latest.href}>İlgili kayda git <span aria-hidden="true">↗</span></Link></>:<><p className="summary-focus-title">Henüz bir güncelleme yok.</p><p>Mesajlar, başvuru aşamaları ve görüşme değişiklikleri burada yer alır.</p><Link href="/aday/bildirimler">Bildirim merkezini aç <span aria-hidden="true">↗</span></Link></>}</PanelState></section>
    </div>
    <div className="summary-content-grid"><div className="summary-main-column">
      <section className="summary-panel" aria-labelledby="summary-applications"><header><div><p className="eyebrow">BAŞVURU TAKİBİ</p><h2 id="summary-applications">Son başvurularınız</h2></div><Link href="/aday/basvurular">Tüm başvurular ↗</Link></header><PanelState {...applications} onRetry={refresh}>{applications.data?.items.length?<ul className="summary-application-list">{applications.data.items.slice(0,3).map(item=><li key={item.id}><div><Link href={`/aday/basvurular/${item.id}`}>{item.job_title}</Link><p>Başvuru: <time dateTime={item.created_at}>{summaryDate(item.created_at)}</time></p></div><span className="candidate-stage-badge" data-stage={item.stage}>{candidateStage(item.stage)}</span></li>)}</ul>:<div className="summary-empty"><h3>İlk başvurunuzla başlayın.</h3><p>İlginizi çeken pozisyonu inceleyin ve başvuruda kullanacağınız CV’yi seçin.</p><Link href="/aday">Açık pozisyonları incele ↗</Link></div>}</PanelState></section>
      <section className="summary-panel" aria-labelledby="summary-notifications"><header><div><p className="eyebrow">İLETİŞİM VE SÜREÇ</p><h2 id="summary-notifications">Son bildirimler</h2></div><Link href="/aday/bildirimler">Tüm bildirimler ↗</Link></header><PanelState {...notifications} onRetry={refresh}>{notifications.data?.items.length?<><p className="summary-unread">{notifications.data.unread_count>0?`${notifications.data.unread_count} okunmamış bildirim` :"Okunmamış bildirim yok."}</p><ul className="summary-notification-list">{notifications.data.items.slice(0,3).map(item=><li key={item.id} data-unread={!item.read_at}><span className="summary-notification-dot" aria-hidden="true"/><div><Link href={item.href}>{item.title}</Link><p>{item.body}</p><time dateTime={item.created_at}>{summaryDate(item.created_at)}</time></div><span className="sr-only">{item.read_at?"Okundu":"Okunmadı"}</span></li>)}</ul></>:<div className="summary-empty"><p>Başvurularınıza ait yeni mesajlar ve süreç güncellemeleri burada listelenir.</p></div>}</PanelState></section>
    </div><aside className="summary-preparation" aria-labelledby="summary-preparation-heading"><p className="eyebrow">HAZIRLIK ALANINIZ</p><h2 id="summary-preparation-heading">Profiliniz ve CV’niz</h2><p>Başvurularınız için bilgilerinizi bir araya getirin.</p><p className="summary-preparation-count">{preparation.every(item=>item.done!==null)?`${complete} / 3 hazırlık adımı tamam` :preparation.some(item=>item.error)?"Bazı hazırlık bilgileri alınamadı.":"Hazırlık bilgileriniz kontrol ediliyor."}</p><ul>{preparation.map(item=><li key={item.title} data-complete={item.done===true}><div><h3>{item.title}</h3><span>{item.error?"Kontrol edilemedi":item.loading?"Yükleniyor…":item.done?"Tamam":"Eklenecek"}</span></div><p>{item.error?"Bilgi alınamadı. Özeti yenileyerek tekrar deneyin.":item.hint}</p><Link href={item.href}>{item.action} ↗</Link></li>)}</ul><Link className="summary-analysis-link" href="/aday/analiz"><PositionIcon kind="document"/><span>CV’nizi başvurmadan inceleyin<small>Hedef pozisyonla eşleşen ifadeleri görün.</small></span><span aria-hidden="true">↗</span></Link></aside></div>
    <p className="summary-timezone">Tüm saatler Türkiye saatine göre gösterilir. Güncel kayıtları almak için özeti yenileyebilirsiniz.</p>
  </div>;
}
