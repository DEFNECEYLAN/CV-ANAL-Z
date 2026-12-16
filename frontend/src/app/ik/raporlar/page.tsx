"use client";

import Link from "next/link";
import {useEffect,useRef,useState,type FormEvent} from "react";
import {api} from "@/lib/api";
import {stageLabel,type Job,type RecruiterReport} from "@/lib/types";
import "@/components/business-features.css";
import "./reports.css";

const initial={start:"",end:"",job_id:""};
const activeStages=["basvuru","on_eleme","sinav","mulakat"];
function csvCell(value:string|number){let text=String(value);if(/^[\s]*[=+@\-]|^[\t\r]/.test(text))text="'"+text;return '"'+text.replaceAll('"','""')+'"';}
function dateLabel(value:string|null){return value?new Intl.DateTimeFormat("tr-TR",{dateStyle:"medium",timeStyle:value.length===10?undefined:"short",timeZone:"Europe/Istanbul"}).format(new Date(value.length===10?value+"T12:00:00Z":value)):"—";}
function days(value:number|null){return value===null?"Ölçüm yok":`${new Intl.NumberFormat("tr-TR",{maximumFractionDigits:1}).format(value)} gün`;}

export default function Reports(){
  const [filters,setFilters]=useState(initial);
  const [applied,setApplied]=useState(initial);
  const [revision,setRevision]=useState(0);
  const [jobs,setJobs]=useState<Job[]>([]);
  const [jobsError,setJobsError]=useState(false);
  const [report,setReport]=useState<RecruiterReport|null>(null);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(true);
  const [filterError,setFilterError]=useState("");
  const filterErrorRef=useRef<HTMLParagraphElement>(null);
  const filtersDirty=JSON.stringify(filters)!==JSON.stringify(applied);
  useEffect(()=>{if(!filterError)return;const frame=requestAnimationFrame(()=>filterErrorRef.current?.focus());return()=>cancelAnimationFrame(frame);},[filterError]);
  useEffect(()=>{let active=true;api.recruiterJobs().then(value=>{if(active){setJobs(value);setJobsError(false);}}).catch(()=>{if(active)setJobsError(true);});return()=>{active=false;};},[revision]);
  useEffect(()=>{
    let active=true;
    api.recruiterReport(applied).then(data=>{if(active){setReport(data);setError("");}})
      .catch((e:Error)=>{if(active)setError(e.message);})
      .finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[applied,revision]);
  function load(value:typeof initial){setLoading(true);setError("");setFilterError("");setFilters(value);setApplied({...value});setRevision(v=>v+1);}
  function apply(event:FormEvent){event.preventDefault();if(filters.start&&filters.end&&filters.start>filters.end){setFilterError("Başlangıç tarihi bitişten sonra olamaz.");return;}load(filters);}
  function lastMonth(){const end=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Istanbul"}).format(new Date());const start=new Date(end+"T12:00:00Z");start.setUTCDate(start.getUTCDate()-29);load({...filters,start:start.toISOString().slice(0,10),end});}
  function boardLink(stage="",job=applied.job_id){const query=new URLSearchParams();if(stage)query.set("stage",stage);if(job)query.set("job_id",job);if(report?.start)query.set("start",report.start);if(report?.end)query.set("end",report.end);return "/ik"+(query.size?"?"+query.toString():"");}
  const ready=!!report&&!loading&&!error;
  const canExport=ready&&!filtersDirty&&!filterError;
  const position=applied.job_id?(jobs.find(job=>String(job.id)===applied.job_id)?.title||report?.jobs[0]?.title||"Seçilen pozisyon"):"Tüm pozisyonlar";
  const period=report?.start||report?.end?`${report.start?dateLabel(report.start):"Başlangıçtan"} — ${report.end?dateLabel(report.end):"Bugüne"}`:"Tüm başvuru tarihleri";
  const active=report?.stages.filter(stage=>activeStages.includes(stage.stage))??[];
  const pending=active.filter(stage=>stage.count>0).sort((a,b)=>(b.average_current_wait_days??-1)-(a.average_current_wait_days??-1)||b.count-a.count);
  const currentCount=active.reduce((sum,stage)=>sum+stage.count,0);
  const interviews=report?.stages.find(stage=>stage.stage==="mulakat")?.count??0;
  function download(){
    if(!report||!canExport)return;
    const rows:(string|number)[][]=[
      ["CvDoJo · İşe alım raporu"],["Başvuru dönemi",period],["Başlangıç tarihi",report.start??"Belirtilmedi"],["Bitiş tarihi",report.end??"Belirtilmedi"],["Pozisyon filtresi",position],["Hazırlanma tarihi (Türkiye)",dateLabel(report.generated_at)],
      [],["Özet","Başvuru sayısı"],["Toplam başvuru",report.total_applications],["Süreçte",currentCount],["Mülakat aşamasında",interviews],["Teklif",report.outcomes.offers],["Olumsuz",report.outcomes.rejected],["Geri çekilen",report.outcomes.withdrawn],
      [],["Aşama","Başvuru","Mevcut ortalama bekleme (gün)","Bekleme süresi bilinen başvuru","Tamamlanan geçiş ortalaması (gün)","Ölçülen geçiş"],
      ...report.stages.map(stage=>[stageLabel(stage.stage),stage.count,stage.average_current_wait_days??"Ölçüm yok",stage.measured_wait_count,stage.average_completed_days??"Ölçüm yok",stage.completed_transitions]),
      [],["Pozisyon","Başvuru","Süreçte","Mülakat","Teklif","Olumsuz","Geri çekilen"],
      ...report.jobs.map(job=>[job.title,job.applications,job.active??job.applications-job.offers-job.rejected-job.withdrawn,job.interviews??"Ölçüm yok",job.offers,job.rejected,job.withdrawn]),
      [],["Not","Aşamalar, seçilen dönemde başvuranların güncel durumudur. Teklif, işe başlama anlamına gelmez. Bilinmeyen süreler sıfır sayılmaz."],
    ];
    const blob=new Blob(['\uFEFF'+rows.map(row=>row.map(csvCell).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"});
    const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=`ise-alim-raporu-${report.start??"tum"}-${report.end??"tarihler"}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <div className="business-page recruiter-report">
    <header className="report-heading"><div><p className="eyebrow">İNSAN KAYNAKLARI / RAPORLAR</p><h1>İşe alımın genel görünümü</h1><p>Başvuru yoğunluğunu görün, bekleyen süreçleri inceleyin.</p></div><div className="report-exports no-print"><button type="button" disabled={!canExport} onClick={download} title="Excel ve diğer tablo uygulamalarında açılabilir">CSV indir</button><button type="button" disabled={!canExport} onClick={()=>window.print()} title="Yazdır penceresinde PDF olarak kaydedebilirsiniz">PDF / Yazdır <span aria-hidden>↗</span></button></div></header>
    <form className="business-toolbar report-filters no-print" onSubmit={apply} aria-label="Rapor filtreleri">
      <div><label htmlFor="report-start">Başvuru başlangıç tarihi</label><input id="report-start" type="date" value={filters.start} onChange={e=>setFilters({...filters,start:e.target.value})}/></div>
      <div><label htmlFor="report-end">Başvuru bitiş tarihi</label><input id="report-end" type="date" value={filters.end} onChange={e=>setFilters({...filters,end:e.target.value})}/></div>
      <div><label htmlFor="report-job">Pozisyon</label><select id="report-job" value={filters.job_id} onChange={e=>setFilters({...filters,job_id:e.target.value})}><option value="">Tüm pozisyonlar</option>{jobs.map(job=><option key={job.id} value={job.id}>{job.title}</option>)}</select></div>
      <button className="portal-button small" type="submit" disabled={loading}>{loading?"Hazırlanıyor…":"Raporu getir"}</button>
      <div className="report-shortcuts"><button type="button" disabled={loading} onClick={lastMonth}>Son 30 gün</button><button type="button" disabled={loading} onClick={()=>load(initial)}>Filtreleri temizle</button></div>
    </form>
    {filterError&&<p ref={filterErrorRef} tabIndex={-1} role="alert" className="business-error no-print">{filterError}</p>}
    {filtersDirty&&<p role="status" className="report-pending-filters no-print">Filtreler değişti. Seçiminizi uygulamak ve indirmek için “Raporu getir” düğmesine basın. Aşağıdaki bilgiler son getirilen rapora aittir.</p>}
    {jobsError&&<p role="status" className="business-report-note no-print">Pozisyon seçenekleri yüklenemedi. Raporu yeniden getirmeyi deneyin.</p>}
    {error&&<div role="alert" className="business-error no-print">{error} <button type="button" onClick={()=>load(applied)}>Yeniden dene</button></div>}
    {loading&&<div className="report-loading no-print" role="status">Başvuru ve süreç kayıtları hazırlanıyor…</div>}
    {ready&&report&&<>
      <div className="report-scope"><p><strong>{position}</strong><span>{period}</span></p><p>Güncellendi · {dateLabel(report.generated_at)}</p></div>
      <section className="report-metrics" aria-label="Süreç özeti">{[
        ["Toplam başvuru",report.total_applications,"Seçilen başvuru döneminde"],
        ["Süreçte",currentCount,"Başvuru, ön eleme, sınav ve mülakat"],
        ["Mülakat aşamasında",interviews,"Güncel başvuru aşamasına göre"],
        ["Teklif verilen",report.outcomes.offers,"İşe başlayan kişi sayısı değildir"],
      ].map(([label,value,note],index)=><article key={label} className={index===1?"report-metric-emphasis":""}><h2>{label}</h2><strong>{value}</strong><p>{note}</p></article>)}</section>
      {report.total_applications===0?<section className="report-empty"><span aria-hidden>—</span><h2>Bu seçimde başvuru bulunmuyor.</h2><p>Tarih aralığını genişletin veya diğer pozisyonları inceleyin.</p><button className="no-print" type="button" onClick={()=>load(initial)}>Tüm başvuruların raporunu aç ↗</button></section>:<>
        <div className="report-overview">
          <section className="report-panel" aria-labelledby="distribution-title"><div className="report-section-title"><span>01</span><div><h2 id="distribution-title">Başvurular hangi aşamada?</h2><p>Seçilen başvuruların güncel dağılımı</p></div></div><div className="report-distribution">{report.stages.map(stage=><div key={stage.stage} className={activeStages.includes(stage.stage)?"":"report-terminal"}><div><span>{stageLabel(stage.stage)}</span><strong>{stage.count}<small> başvuru</small></strong></div><div className="report-bar" aria-hidden><span style={{width:`${stage.count/report.total_applications*100}%`}}/></div></div>)}</div><p className="report-note">Bu dağılım bir dönüşüm oranı değildir; başvuruların bugün bulunduğu aşamayı gösterir.</p></section>
          <section className="report-panel" aria-labelledby="waiting-title"><div className="report-section-title"><span>02</span><div><h2 id="waiting-title">Nerede bekleme var?</h2><p>Aktif aşamaları inceleyerek sıradaki işi seçin</p></div></div>{pending.length===0?<div className="report-quiet"><h3>Aktif süreç bulunmuyor.</h3><p>Bu seçimdeki başvurular sonuçlandırılmış.</p></div>:<div className="report-waiting">{pending.map(stage=><article key={stage.stage}><div><h3>{stageLabel(stage.stage)}</h3><p>{stage.count} başvuru bekliyor</p></div><div className="report-wait-value"><strong>{days(stage.average_current_wait_days)}</strong><small>{stage.measured_wait_count>0?`${stage.measured_wait_count} başvuruda ortalama` :"Aşamaya giriş kaydı bilinmiyor"}</small></div><Link className="no-print" href={boardLink(stage.stage)} aria-label={`${stageLabel(stage.stage)} aşamasındaki başvuruları incele`}>İncele ↗</Link></article>)}</div>}<p className="report-note">Bekleme süresi yalnızca aşamaya giriş tarihi bilinen kayıtlarda hesaplanır. Eksik süreler sıfır kabul edilmez.</p></section>
        </div>
        <section className="report-positions" aria-labelledby="positions-title"><div className="report-section-title"><span>03</span><div><h2 id="positions-title">Pozisyonlar nasıl ilerliyor?</h2><p>Başvuru sayısı ve güncel süreç durumu</p></div></div><div className="report-job-list">{report.jobs.map(job=><article key={job.job_id}><header><div><h3>{job.title}</h3><p>{job.applications} başvuru</p></div><Link className="no-print" href={boardLink("",String(job.job_id))} aria-label={`${job.title} başvurularını incele`}>Başvuruları incele ↗</Link></header><dl>{[["Süreçte",job.active??job.applications-job.offers-job.rejected-job.withdrawn],["Mülakat",job.interviews??"—"],["Teklif",job.offers],["Olumsuz",job.rejected],["Geri çekilen",job.withdrawn]].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></article>)}</div></section>
        <details className="report-method"><summary>Süre ölçümleri ve raporun kapsamı</summary><p>Tarih filtresi Türkiye saatine göre başvuru tarihini seçer. Aşamalar bu grubun güncel durumudur; seçilen tarihlerde gerçekleşen bütün olayların sayısı değildir.</p><div className="report-duration-list">{report.stages.filter(stage=>activeStages.includes(stage.stage)).map(stage=><div key={stage.stage}><span>{stageLabel(stage.stage)}</span><strong>{days(stage.average_completed_days)}</strong><small>{stage.completed_transitions} tamamlanmış geçiş</small></div>)}</div><p>Buradaki süreler yalnızca kaydı bulunan tamamlanmış aşama geçişlerinin ortalamasıdır. Başvuru sayısı benzersiz kişi sayısı değildir; aynı kişi farklı pozisyonlara başvurabilir.</p></details>
      </>}
      <footer className="report-footer"><span>CvDoJo · İşe alım raporu</span><p>Başvuruların güncel durumunu özetler. Nihai karar aday değerlendirmesi ve görüşme kayıtlarıyla birlikte verilir.</p></footer>
    </>}
  </div>;
}
