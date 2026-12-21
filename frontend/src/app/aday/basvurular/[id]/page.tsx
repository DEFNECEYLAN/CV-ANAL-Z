"use client";
import Link from "next/link";
import {useParams,useRouter} from "next/navigation";
import {useEffect,useState} from "react";
import {api,ApiError} from "@/lib/api";
import type {CandidateApplicationDetail} from "@/lib/types";
import {candidateStage,candidateStageHint,candidateDate} from "@/lib/candidate-status";
import {ScoreRing} from "@/components/ScoreRing";
import {JobBasisNotice} from "@/components/JobBasisNotice";
import {AnalysisExplanation} from "@/components/AnalysisExplanation";
import {NotificationAnchor} from "@/components/NotificationAnchor";
import {ApplicationWithdrawal} from "@/components/ApplicationWithdrawal";
import {ApplicationMessages} from "@/components/ApplicationMessages";
import {ApplicationInterviews} from "@/components/Interviews";
import {CandidateExamLink} from "@/components/CandidateExamLink";
import "../applications.css";

export default function MyApplication(){
 const params=useParams<{id:string}>();const router=useRouter();const id=Number(params.id);const valid=/^\d+$/.test(params.id)&&Number.isSafeInteger(id)&&id>0&&id<=2147483647;
 const [result,setResult]=useState<{id:number;data?:CandidateApplicationDetail;error?:string}|null>(null);const [retry,setRetry]=useState(0);
 useEffect(()=>{if(!valid)return;let active=true;api.myApplication(id).then(data=>{if(active)setResult({id,data});}).catch((e:Error)=>{if(!active)return;if(e instanceof ApiError&&e.status===401)router.replace("/giris");else setResult({id,error:e.message});});return()=>{active=false;};},[id,valid,retry,router]);
 const current=result?.id===id?result:null;const error=!valid?"Başvuru bulunamadı.":current?.error;const application=current?.data;
 return <div className="candidate-application-detail"><Link href="/aday/basvurular" className="text-sm text-muted">← Başvurularıma dön</Link>{error?<div role="alert" className="candidate-message"><p>{error}</p><button type="button" onClick={()=>setRetry(v=>v+1)}>Yeniden dene</button></div>:!application?<p role="status" className="candidate-message">Başvuru ayrıntıları yükleniyor…</p>:<><NotificationAnchor/><header className="candidate-page-heading"><p className="eyebrow">BAŞVURU #{application.id}</p><h1>{application.job_title}</h1><p>Başvuru: {candidateDate(application.created_at)} · Türkiye saati</p></header><nav className="application-section-links" aria-label="Başvuru bölümleri"><a href="#basvuru-durumu">Güncel durum</a><a href="#mesajlar">Mesajlar</a><a href="#mulakatlar">Görüşmeler</a><a href="#degerlendirme">Değerlendirme</a><a href="#kayitli-analiz">CV analizi</a></nav><section id="basvuru-durumu" className="candidate-status-card" aria-label="Başvurunun güncel durumu"><div><p className="eyebrow">GÜNCEL AŞAMA</p><h2>{candidateStage(application.stage)}</h2><p>{candidateStageHint(application.stage)}</p>{application.job_status!=="published"&&<p className="candidate-closed-note">İlan yeni başvuruya kapalıdır; mevcut başvurunuz ve değerlendirme kayıtlarınız korunur.</p>}</div></section>

 {application.cover_letter&&<section className="candidate-status-card" aria-label="Gönderdiğiniz ön yazı"><div><p className="eyebrow">BAŞVURU BELGELERİNİZ</p><h2>Gönderdiğiniz ön yazı</h2><p style={{whiteSpace:"pre-wrap"}}>{application.cover_letter}</p></div></section>}
 <ApplicationMessages key={`messages-${application.id}`} applicationId={application.id} role="candidate"/>
 <section id="degerlendirme" className="candidate-status-card" aria-label="Başvuruya ait mesleki değerlendirme"><div><p className="eyebrow">MESLEKİ DEĞERLENDİRME</p><h2>Başvurunuza ait değerlendirme</h2><CandidateExamLink application={application}/></div></section>
 <ApplicationInterviews key={`${application.id}-${application.stage}`} applicationId={application.id}/>
 <section id="kayitli-analiz" className="candidate-analysis-overview" aria-label="Kaydedilen CV analizi"><div aria-hidden="true"><ScoreRing score={application.score} size={112}/></div><div><p className="eyebrow">KAYDEDİLEN CV ANALİZİ</p><h2>Özgeçmişinizin pozisyonla eşleşmesi</h2><p>Kaydedilen CV uyumu: {application.score} / 100. Bu değer CV metni ile başvuru anındaki ilan koşullarının eşleşmesini gösterir.</p><p>{application.summary}</p><dl><div><dt>Yetkinlik eşleşmesi</dt><dd>{application.skill_score} / 100</dd></div><div><dt>Metin benzerliği</dt><dd>{application.semantic_score} / 100</dd></div></dl><p className="candidate-cv-name">Analiz edilen belge: {application.cv_filename}</p></div></section>
 {application.job_basis&&<JobBasisNotice basis={application.job_basis}/>} {application.explanation&&<AnalysisExplanation report={application.explanation}/>} <ApplicationWithdrawal key={`withdrawal-${application.id}`} applicationId={application.id} stage={application.stage} candidate onRefresh={async()=>{const data=await api.myApplication(id);setResult({id,data});}}/></>}</div>;
}
