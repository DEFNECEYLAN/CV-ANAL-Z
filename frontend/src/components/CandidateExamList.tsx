"use client";

import Link from "next/link";
import {useState} from "react";
import type {ExamLink} from "@/lib/types";
import {PositionIcon} from "./PositionIcon";

const states:Record<string,{label:string;action:string;order:number}>={
  started:{label:"Devam ediyor",action:"Devam et",order:0},
  ready:{label:"Hazır",action:"Sınava git",order:1},
  submitted:{label:"Tamamlandı",action:"Sonucu gör",order:2},
  cancelled:{label:"İptal edildi",action:"Kaydı gör",order:3},
};

export function CandidateExamList({exams,loading,error,onRetry}:{exams:ExamLink[];loading:boolean;error:string;onRetry:()=>void}) {
  const [expanded,setExpanded]=useState(false);
  const sorted=[...exams].sort((a,b)=>(states[a.status]?.order??4)-(states[b.status]?.order??4)||b.id-a.id);
  const visible=expanded?sorted:sorted.slice(0,3);
  return <section id="degerlendirmeler" className="positions-exams" aria-labelledby="positions-exams-heading">
    <header><span className="positions-small-icon"><PositionIcon kind="clock"/></span><div><h2 id="positions-exams-heading">Mesleki değerlendirmelerim</h2><p>Sınavlarınız ve kayıtlı sonuçlarınız.</p></div>{!loading&&!error&&<span className="positions-count">{exams.length}</span>}</header>
    {error?<div className="positions-exam-notice" role="alert"><p>{error}</p><button type="button" onClick={onRetry}>Sınavları yeniden yükle</button></div>:loading?<p className="positions-exam-notice" role="status">Değerlendirmeler yükleniyor…</p>:exams.length===0?<p className="positions-exam-notice">Henüz bir değerlendirme kaydınız yok. Bir pozisyon seçerek mesleki değerlendirmenizi başlatabilirsiniz.</p>:<>
      <ul>{visible.map(exam=>{const state=states[exam.status]??{label:"Kayıtlı",action:"Kaydı aç"};return <li key={exam.id}><div className="positions-exam-meta"><span>DEĞERLENDİRME #{exam.id}</span><span data-exam-status={exam.status}>{state.label}</span></div><h3>{exam.job_title}</h3><div className="positions-exam-action"><span>{exam.status==="submitted"&&exam.score!==null?`Puan: ${Math.round(exam.score)} / 100`:exam.status==="started"?"Başlattığınız sınava dönün.":exam.status==="ready"?"Başlamaya hazır.":"Değerlendirme kaydı"}</span><Link href={`/sinav/${exam.id}`} aria-label={`${exam.job_title} · ${state.action} · #${exam.id}`}>{state.action}<PositionIcon kind="arrow"/></Link></div></li>;})}</ul>
      {exams.length>3&&<button type="button" className="positions-exams-toggle" aria-expanded={expanded} onClick={()=>setExpanded(value=>!value)}>{expanded?"Daha az göster":`Tüm değerlendirmeleri göster (${exams.length})`}</button>}
    </>}
  </section>;
}
