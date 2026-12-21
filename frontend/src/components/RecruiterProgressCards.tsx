"use client";
import Link from "next/link";
import type {ReactNode} from "react";
import type {Application} from "@/lib/types";
import {rememberRecruiterScroll} from "@/lib/workspace-navigation";
import {ApplicationProgress} from "./ApplicationProgress";
import {scoreTone} from "./ScoreRing";
import "./recruiter-progress.css";

type Props={rows:Application[];busy:boolean;comparison:(row:Application)=>ReactNode;repeatBadge:(row:Application)=>ReactNode;dateLabel:(date:string)=>string;onStageChange:(row:Application)=>void};

export function RecruiterProgressCards({rows,busy,comparison,repeatBadge,dateLabel,onStageChange}:Props){
 return <section className="recruiter-progress-cards" aria-label="Adayların başvuru aşamaları" aria-busy={busy}>
  {rows.map(row=><article key={row.id} className="recruiter-progress-card" aria-labelledby={`progress-candidate-${row.id}`} data-application-id={row.id}>
   <header className="recruiter-progress-heading">
    <div><h2 id={`progress-candidate-${row.id}`}>{row.full_name}</h2><p>{row.job_title}</p><p className="recruiter-progress-email">{row.email}</p></div>
    <div className={`recruiter-progress-score ${scoreTone(row.score)}`} aria-label={`CV uyumu: ${Math.round(row.score)} / 100`}><span>CV uyumu</span><strong>{Math.round(row.score)}<small> / 100</small></strong></div>
   </header>
   {repeatBadge(row)}
   <div className="recruiter-progress-meta"><time dateTime={row.created_at}>Başvuru: {dateLabel(row.created_at)}</time>{row.exam_score!=null&&<span>Sınav: {Math.round(row.exam_score)} / 100</span>}</div>
   <ApplicationProgress stage={row.stage} audience="recruiter"/>
   <footer className="recruiter-progress-actions">
    {comparison(row)}
    <div><Link href={`/ik/aday/${row.id}`} onClick={rememberRecruiterScroll} className="portal-button small">Başvuruyu incele <span aria-hidden="true">↗</span></Link><button type="button" className="recruiter-progress-change" disabled={busy||row.stage==="geri_cekildi"} aria-describedby={row.stage==="geri_cekildi"?`progress-locked-${row.id}`:undefined} onClick={()=>onStageChange(row)}>Aşamayı değiştir</button></div>
   </footer>
   {row.stage==="geri_cekildi"&&<p id={`progress-locked-${row.id}`} className="recruiter-progress-lock">Aday başvurusunu geri çektiği için aşama değiştirilemez.</p>}
  </article>)}
 </section>;
}
