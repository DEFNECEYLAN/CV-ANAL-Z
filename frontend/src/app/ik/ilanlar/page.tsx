"use client";
import Link from "next/link";
import {useEffect,useState} from "react";
import {api} from "@/lib/api";
import type {Job,JobStatus} from "@/lib/types";
import {JobHistory} from "@/components/JobHistory";
import {JobFacts} from "@/components/JobFacts";
import "@/components/business-features.css";
import "./jobs.css";
const statuses:Record<JobStatus,string>={draft:"Taslak",published:"Yayında",closed:"Kapalı"};
export default function JobsPage(){
 const [jobs,setJobs]=useState<Job[]>([]);const [filter,setFilter]=useState("all");const [history,setHistory]=useState<number|null>(null);const [error,setError]=useState("");const [loading,setLoading]=useState(true);const [revision,setRevision]=useState(0);
 useEffect(()=>{let active=true;api.recruiterJobs().then(rows=>{if(active){setJobs(rows);setError("");}}).catch((e:Error)=>{if(active)setError(e.message);}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[revision]);
 const visible=jobs.filter(job=>filter==="all"||job.status===filter);
 return <div className="job-workflow"><header className="job-page-header"><div><p className="eyebrow">İNSAN KAYNAKLARI · İLAN YÖNETİMİ</p><h1>İlanlar ve yayın süreci</h1><p>Pozisyonları yönetin, yayımlayın ve başvuru sürecini takip edin.</p></div><Link href="/ik/ilanlar/yeni" className="portal-button small">Yeni ilan oluştur <span aria-hidden>＋</span></Link></header>
 <div className="job-list-summary" aria-label="İlan özeti">{Object.entries(statuses).map(([status,label])=><div key={status}><span>{label}</span><strong>{loading?"…":error?"—":jobs.filter(job=>job.status===status).length}</strong></div>)}</div>
 {error&&<div role="alert" className="review-error"><p>{error}</p><button type="button" onClick={()=>{setLoading(true);setRevision(v=>v+1);}}>Yeniden dene</button></div>}
 <div className="job-list-workspace"><section aria-label="Kurum ilanları"><label className="job-filter">Duruma göre filtrele<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Tüm ilanlar ({jobs.length})</option>{Object.entries(statuses).map(([status,label])=><option key={status} value={status}>{label} ({jobs.filter(job=>job.status===status).length})</option>)}</select></label>{loading&&<p role="status" className="job-empty">İlanlar yükleniyor…</p>}{!loading&&!error&&visible.length===0&&<p className="job-empty">Bu görünümde ilan bulunmuyor. Yeni bir taslak oluşturabilirsiniz.</p>}<div className="job-list">{visible.map(job=><article key={job.id} className="job-record"><header><h2>{job.title}</h2><span className="job-status" data-status={job.status}>{statuses[job.status]}</span></header><p className="job-record-meta">{job.department} · {job.level} · {job.location}</p><JobFacts job={job}/><p className="job-record-description">{job.description||"İlan metni henüz eklenmedi."}</p><div className="job-skills">{job.skills.map(skill=><span key={skill}>{skill}</span>)}</div><p className="job-record-meta">Sürüm {job.version} · {job.application_count??0} başvuru</p><div className="job-record-actions"><Link href={`/ik/ilanlar/${job.id}/duzenle`} aria-label={`${job.title} ilanını düzenle`}>Düzenle ↗</Link><button type="button" aria-expanded={history===job.id} onClick={()=>setHistory(current=>current===job.id?null:job.id)} aria-label={`${job.title} değişiklik geçmişi`}>{history===job.id?"Geçmişi kapat":"Değişiklik geçmişi"}</button></div>{history===job.id&&<JobHistory key={`${job.id}-${job.version}`} jobId={job.id}/>}</article>)}</div></section></div></div>;
}
