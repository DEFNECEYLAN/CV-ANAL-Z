"use client";

import Link from "next/link";
import {WorkflowSteps} from "@/components/WorkflowSteps";
import {useRouter,useSearchParams} from "next/navigation";
import {useEffect,useState} from "react";
import {StageChangeDialog} from "@/components/StageChangeDialog";
import {PositionIcon} from "@/components/PositionIcon";
import {scoreTone} from "@/components/ScoreRing";
import {api} from "@/lib/api";
import {rememberRecruiterScroll,restoreRecruiterScroll} from "@/lib/workspace-navigation";
import {STAGES,type Application,type Stats} from "@/lib/types";
import "./recruiter.css";

function timestamp(value:string){const date=new Date(/(?:Z|[+-]\d{2}:\d{2})$/.test(value)?value:`${value}Z`);return Number.isNaN(date.getTime())?0:date.getTime();}
function applicationDate(value:string){const time=timestamp(value);return time?new Intl.DateTimeFormat("tr-TR",{dateStyle:"medium",timeZone:"Europe/Istanbul"}).format(time):"Tarih bilgisi yok";}

function StageSelect({row,onChange}:{row:Application;onChange:(id:number,stage:string)=>void}){
  return <div className="recruiter-stage-control"><select aria-label="Aşama" title={`${row.full_name} başvuru aşaması`} id={`stage-${row.id}`} value={row.stage} disabled={row.stage==="geri_cekildi"} onChange={event=>onChange(row.id,event.target.value)}>{STAGES.map(stage=><option key={stage.id} value={stage.id} disabled={stage.id==="geri_cekildi"}>{stage.label}</option>)}</select></div>;
}

export default function RecruiterWorkspace(){
  const searchParams=useSearchParams();const router=useRouter();
  const [moveTarget,setMoveTarget]=useState<{candidate:Application;stage:string}|null>(null);
  const [stats,setStats]=useState<Stats|null>(null);
  const [rows,setRows]=useState<Application[]>([]);
  const [selectedIds,setSelectedIds]=useState<number[]>([]);
  const [jobFilter,setJobFilter]=useState("");
  const [stageFilter,setStageFilter]=useState("");
  const [cohort,setCohort]=useState({start:"",end:""});
  const [query,setQuery]=useState("");
  const [sort,setSort]=useState("newest");
  const [view,setView]=useState<"board"|"table">("table");
  useEffect(()=>{
    function readFilters(){
      const params=new URLSearchParams(searchParams.toString());
      const job=params.get("job_id")||"";const stage=params.get("stage")||"";
      setJobFilter(/^[1-9]\d{0,9}$/.test(job)&&Number(job)<=2147483647?job:"");
      setStageFilter(STAGES.some(item=>item.id===stage)?stage:"");
      const date=(key:string)=>{const value=params.get(key)||"";return /^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))?value:"";};
      setCohort({start:date("start"),end:date("end")});
      setQuery((params.get("q")||"").slice(0,160));
      setSort(["score_desc","score_asc","name"].includes(params.get("sort")||"")?params.get("sort")!:"newest");
      setView(params.get("view")==="board"?"board":"table");
      sessionStorage.setItem("cvdojo:ik-list","/ik"+(params.size?"?"+params.toString():""));
    }
    readFilters();
  },[searchParams]);
  const [error,setError]=useState("");
  const [statsError,setStatsError]=useState("");
  const [loading,setLoading]=useState(true);
  const [statsLoading,setStatsLoading]=useState(true);
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    let active=true;
    api.stats("").then(data=>{if(active){setStats(data);setStatsError("");}}).catch((e:Error)=>{if(active)setStatsError(e.message);}).finally(()=>{if(active)setStatsLoading(false);});
    api.applications("").then(data=>{if(active){setRows(data);setError("");setSelectedIds(ids=>ids.filter(id=>data.some(row=>row.id===id)));}}).catch((e:Error)=>{if(active)setError(e.message);}).finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[revision]);
  useEffect(()=>{if(loading)return;const frame=requestAnimationFrame(restoreRecruiterScroll);return()=>cancelAnimationFrame(frame);},[loading]);
  function refresh(){setLoading(true);setStatsLoading(true);setError("");setStatsError("");setRevision(value=>value+1);}
  function move(id:number,stage:string){const candidate=rows.find(row=>row.id===id);if(candidate&&candidate.stage!==stage&&candidate.stage!=="geri_cekildi"&&stage!=="geri_cekildi")setMoveTarget({candidate,stage});}
  function moved(updated:Application){setRows(current=>current.map(row=>row.id===updated.id?updated:row));setMoveTarget(null);api.stats("").then(setStats).catch((e:Error)=>setStatsError(e.message));}
  const selected=selectedIds.map(id=>rows.find(row=>row.id===id)).filter((row):row is Application=>Boolean(row));
  const selectedJob=selected[0]?.job_id;
  const search=query.trim().toLocaleLowerCase("tr");
  const visibleRows=rows.filter(row=>(!jobFilter||row.job_id===Number(jobFilter))&&(!stageFilter||row.stage===stageFilter)&&(!cohort.start||timestamp(row.created_at)>=Date.parse(cohort.start+"T00:00:00+03:00"))&&(!cohort.end||timestamp(row.created_at)<Date.parse(cohort.end+"T00:00:00+03:00")+86400000)&&(!search||[row.full_name,row.email,row.job_title].join(" ").toLocaleLowerCase("tr").includes(search))).sort((a,b)=>{
    if(sort==="score_desc")return b.score-a.score||b.id-a.id;
    if(sort==="score_asc")return a.score-b.score||b.id-a.id;
    if(sort==="name")return a.full_name.localeCompare(b.full_name,"tr")||a.id-b.id;
    return timestamp(b.created_at)-timestamp(a.created_at)||b.id-a.id;
  });
  const jobs=[...new Map(rows.map(row=>[row.job_id,row.job_title])).entries()].sort((a,b)=>a[1].localeCompare(b[1],"tr"));
  const filtered=Boolean(query||jobFilter||stageFilter||cohort.start||cohort.end);
  const hiddenSelected=selected.filter(row=>!visibleRows.some(visible=>visible.id===row.id)).length;
  function updateFilters(values:Record<string,string>){const params=new URLSearchParams(window.location.search);for(const [key,value] of Object.entries(values)){if(value)params.set(key,value);else params.delete(key);}window.history.replaceState(window.history.state,"","/ik"+(params.size?"?"+params.toString():""));}
  function clearFilters(){setQuery("");setJobFilter("");setStageFilter("");setCohort({start:"",end:""});updateFilters({q:"",job_id:"",stage:"",start:"",end:""});}
  function comparisonDisabled(row:Application){return !selectedIds.includes(row.id)&&(selectedIds.length>=3||(selectedJob!==undefined&&selectedJob!==row.job_id)||selected.some(candidate=>candidate.email.toLowerCase()===row.email.toLowerCase()));}
  function toggleComparison(row:Application){if(comparisonDisabled(row))return;setSelectedIds(current=>{if(current.includes(row.id))return current.filter(id=>id!==row.id);const chosen=rows.filter(item=>current.includes(item.id));return current.length<3&&chosen.every(item=>item.job_id===row.job_id&&item.email.toLowerCase()!==row.email.toLowerCase())?[...current,row.id]:current;});}
  function comparison(row:Application){return <label className="comparison-checkbox" draggable={false}><input type="checkbox" checked={selectedIds.includes(row.id)} disabled={comparisonDisabled(row)} onChange={()=>toggleComparison(row)} aria-label={`Karşılaştırmaya ekle: ${row.full_name} · başvuru ${row.id}`}/><span>Karşılaştır</span></label>;}
  const candidateCounts=new Map<string,number>();const repeatedCounts=new Map<string,number>();
  for(const row of rows){const email=row.email.trim().toLowerCase();candidateCounts.set(email,(candidateCounts.get(email)||0)+1);const key=email+":"+row.job_id;repeatedCounts.set(key,(repeatedCounts.get(key)||0)+1);}
  function repeatBadge(row:Application){const email=row.email.trim().toLowerCase();return (candidateCounts.get(email)||0)>1?<span className="application-repeat" title="Bu adayın kayıtları ayrı başvurulardır; tarih ve ilan bilgisiyle değerlendirin.">{(repeatedCounts.get(email+":"+row.job_id)||0)>1?"Tekrarlayan başvuru":"Diğer başvurusu var"}</span>:null;}
  function openRow(event:React.MouseEvent<HTMLTableRowElement>,row:Application){if((event.target as Element).closest("a,button,input,select,label,summary"))return;if(window.getSelection()?.toString())return;rememberRecruiterScroll();if(event.ctrlKey||event.metaKey)window.open(`/ik/aday/${row.id}`,"_blank","noopener,noreferrer");else router.push(`/ik/aday/${row.id}`);}
  const metrics=[{label:"Açık ilan",value:stats?.jobs,detail:"Yayımdaki pozisyonlar"},{label:"Toplam başvuru",value:stats?.applications,detail:"Kayıtlı tüm başvurular"},{label:"Ortalama CV uyumu",value:stats?.average_score,detail:"İlan gereksinimleriyle eşleşme"},{label:"İlerleyen aday",value:stats?.advanced,detail:"Süreçte ilerleyen başvurular"}];
  return <div className="recruiter-workspace">
    {moveTarget&&<StageChangeDialog key={`${moveTarget.candidate.id}-${moveTarget.stage}`} candidate={moveTarget.candidate} stage={moveTarget.stage} onSaved={moved} onCancel={()=>setMoveTarget(null)}/>}
    <header className="recruiter-heading"><div><p className="eyebrow">İNSAN KAYNAKLARI / BAŞVURU YÖNETİMİ</p><h1>Aday panosu</h1><p>İlanı seçin, adayın detayını açın ve sonraki adımı belirleyin.</p></div><Link href="/ik/ilanlar" className="flow-back">İlanları yönet <span aria-hidden="true">↗</span></Link></header>
    <WorkflowSteps steps={[{label:"İlanı seç"},{label:"Adayları incele"},{label:"Karar ver / görüşme planla"}]} current={jobFilter?2:1}/><p className="recruiter-current-task">{jobFilter?"Bu ilana ait adayları inceleyin. Aynı pozisyondan 2–3 aday seçerek karşılaştırabilir, aday ayrıntılarından karar veya görüşme kaydı oluşturabilirsiniz.":"Pozisyon filtresinden bir ilan seçerek başlayın. Aday adına tıklayarak başvuru ayrıntılarını açabilirsiniz."}</p>
    <details className="flow-secondary"><summary>Genel işe alım özeti</summary><section className="recruiter-metrics" aria-label="Genel işe alım özeti">{metrics.map((metric,index)=><article key={metric.label}><div><span>{metric.label}</span><span aria-hidden="true">{String(index+1).padStart(2,"0")}</span></div><strong>{statsLoading?"…":metric.value===undefined?"—":Math.round(metric.value*10)/10}</strong><p>{metric.detail}</p></article>)}</section>
    <p className="recruiter-scope-note">Genel özet tüm kayıtları kapsar; aşağıdaki filtrelerden etkilenmez.</p>
    </details>
    {statsError&&<div className="recruiter-error" role="alert"><p>Genel özet alınamadı: {statsError}</p><button onClick={refresh} type="button">Yeniden dene</button></div>}
    {(cohort.start||cohort.end)&&<p className="recruiter-footnote" role="status">Rapor dönemi: {cohort.start||"Başlangıçtan"} — {cohort.end||"Bugüne"}. Başvuru tarihine göre, Türkiye saatiyle filtreleniyor. <button type="button" onClick={clearFilters}>Rapor filtrelerini temizle</button></p>}
    <section className="recruiter-filters" aria-label="Aday arama ve filtreler"><div><label htmlFor="recruiter-job">Pozisyon filtresi</label><select id="recruiter-job" value={jobFilter} onChange={event=>{setJobFilter(event.target.value);setSelectedIds([]);updateFilters({job_id:event.target.value});}}><option value="">Tüm pozisyonlar</option>{jobs.map(([id,title])=><option key={id} value={id}>{title}</option>)}</select></div><div className="recruiter-search"><label htmlFor="recruiter-query">Aday veya pozisyon ara</label><div><PositionIcon kind="search"/><input id="recruiter-query" type="search" placeholder="Ad, e-posta veya pozisyon" value={query} maxLength={160} onChange={event=>{setQuery(event.target.value);updateFilters({q:event.target.value});}}/></div></div><div><label htmlFor="recruiter-stage">Aşama filtresi</label><select id="recruiter-stage" value={stageFilter} onChange={event=>{setStageFilter(event.target.value);updateFilters({stage:event.target.value});}}><option value="">Tüm aşamalar</option>{STAGES.map(stage=><option key={stage.id} value={stage.id}>{stage.label}</option>)}</select></div><div><label htmlFor="recruiter-sort">Sıralama</label><select id="recruiter-sort" value={sort} onChange={event=>{setSort(event.target.value);updateFilters({sort:event.target.value==="newest"?"":event.target.value});}}><option value="newest">En yeni başvurular</option><option value="score_desc">CV uyumu: yüksekten düşüğe</option><option value="score_asc">CV uyumu: düşükten yükseğe</option><option value="name">Aday adı: A–Z</option></select></div></section>
    <div className="recruiter-results-toolbar"><p role="status">{loading?"Başvurular yükleniyor…":error&&rows.length===0?"Başvurular alınamadı":<><strong>{visibleRows.length}</strong> başvuru{filtered&&<span> / {rows.length} kayıt içinde</span>}</>}</p><div><div className="recruiter-view-switch" role="group" aria-label="Başvuru görünümü"><button type="button" aria-pressed={view==="board"} onClick={()=>{setView("board");updateFilters({view:"board"});}}>Aşama panosu</button><button type="button" aria-pressed={view==="table"} onClick={()=>{setView("table");updateFilters({view:""});}}>Liste görünümü</button></div><button className="recruiter-refresh" type="button" onClick={refresh} disabled={loading||statsLoading}><PositionIcon kind="refresh"/>Verileri yenile</button></div></div>
    {filtered&&<div className="recruiter-filter-summary"><span>Arama ve filtreler uygulanıyor.</span><button type="button" onClick={clearFilters}>Filtreleri temizle</button></div>}
    {error&&<div className="recruiter-error" role="alert"><p>{error}</p><button type="button" onClick={refresh}>Yeniden dene</button></div>}
    {selected.length>0?<section data-has-selection={selected.length>0} className="comparison-selector recruiter-comparison" aria-label="Karşılaştırma seçimi"><div className="comparison-selector-heading"><div><h2>Adayları karşılaştırın</h2><p>Aynı pozisyondan 2–3 farklı aday seçin. Seçim sırası karşılaştırmada korunur.</p></div><div className="comparison-selector-actions">{selected.length>=2?<Link className="portal-button small" href={`/ik/karsilastir?adaylar=${selectedIds.join(",")}`} onClick={rememberRecruiterScroll}>Seçilenleri karşılaştır <span aria-hidden="true">↗</span></Link>:<button type="button" disabled className="portal-button small">Seçilenleri karşılaştır</button>}{selected.length>0&&<button type="button" onClick={()=>setSelectedIds([])}>Seçimi temizle</button>}</div></div><div className="comparison-selection" aria-live="polite"><p>{selected.length}/3 başvuru seçildi{selected.length>0?` · ${selected[0].job_title}`:" · Adayların yanındaki kutuları işaretleyin."}</p><div className="comparison-chips">{selected.map(row=><button key={row.id} type="button" onClick={()=>toggleComparison(row)} aria-label={`${row.full_name} seçimini kaldır`}>{row.full_name}<span aria-hidden="true">×</span></button>)}</div>{hiddenSelected>0&&<p className="recruiter-hidden-selection">Seçtiğiniz {hiddenSelected} başvuru mevcut filtrenin dışında; karşılaştırmaya dahil edilmeye devam eder.</p>}</div></section>:<p className="recruiter-comparison-hint" role="status">0/3 başvuru seçildi · Karşılaştırmak için aynı ilandan 2–3 adayın kutusunu işaretleyin.</p>}
    {visibleRows.length>0&&view==="board"&&<p className="recruiter-scroll-hint">Diğer aşamalar için panoyu yatay kaydırabilirsiniz.</p>}
    {!loading&&error&&rows.length===0?null:!loading&&!error&&visibleRows.length===0?<section className="recruiter-empty"><PositionIcon kind="role"/><h2>{rows.length===0?"Henüz başvuru bulunmuyor.":"Bu filtrelerle eşleşen başvuru yok."}</h2><p>{rows.length===0?"Yayımlanan pozisyonlara gelen başvurular burada listelenir.":"Aramayı değiştirin veya filtreleri temizleyerek tüm başvuruları görün."}</p>{rows.length===0?<Link href="/ik/ilanlar">İlanları incele ↗</Link>:<button type="button" onClick={clearFilters}>Tüm başvuruları göster</button>}</section>:view==="board"?<div className="recruiter-board" role="region" aria-label="Başvuru aşamaları" tabIndex={0} aria-busy={loading}>{STAGES.filter(stage=>!stageFilter||stage.id===stageFilter).map(stage=><section key={stage.id} aria-label={`${stage.label} aşaması`} className="recruiter-stage" onDragOver={event=>{if(stage.id!=="geri_cekildi")event.preventDefault();}} onDrop={event=>{event.preventDefault();const id=Number(event.dataTransfer.getData("text/plain"));if(id)move(id,stage.id);}}><header><h2>{stage.label}</h2><span>{loading&&rows.length===0?"…":visibleRows.filter(row=>row.stage===stage.id).length}</span></header>{stage.id==="geri_cekildi"&&<p className="recruiter-terminal-note">Bu aşama adayın geri çekme işlemiyle belirlenir.</p>}<div className="recruiter-stage-cards">{visibleRows.filter(row=>row.stage===stage.id).map(row=><article key={row.id} draggable={row.stage!=="geri_cekildi"} onDragStart={event=>event.dataTransfer.setData("text/plain",String(row.id))} className="recruiter-candidate-card">{comparison(row)}<Link href={`/ik/aday/${row.id}`} onClick={rememberRecruiterScroll} className="recruiter-candidate-link"><div><h3>{row.full_name}</h3>{repeatBadge(row)}<span className={scoreTone(row.score)}>{Math.round(row.score)}<small>CV uyumu</small></span></div><p>{row.job_title}</p><span className="recruiter-card-date">{applicationDate(row.created_at)}</span>{row.exam_score!=null&&<span className="recruiter-card-exam">Sınav: {Math.round(row.exam_score)} / 100</span>}</Link><StageSelect row={row} onChange={move}/></article>)}{!loading&&visibleRows.every(row=>row.stage!==stage.id)&&<p className="recruiter-stage-empty">Bu aşamada aday yok.</p>}</div></section>)}</div>:<div className="recruiter-table-scroll" role="region" aria-label="Başvuru listesi" tabIndex={0}><table className="recruiter-table"><caption className="sr-only">Filtrelenen aday başvuruları</caption><thead><tr><th scope="col">Seçim</th><th scope="col">Aday</th><th scope="col">Pozisyon</th><th scope="col">CV uyumu</th><th scope="col">Sınav</th><th scope="col">Başvuru</th><th scope="col">Aşama</th></tr></thead><tbody>{visibleRows.map(row=><tr key={row.id} className="recruiter-clickable-row" onClick={event=>openRow(event,row)}><td data-label="Seçim">{comparison(row)}</td><th scope="row" data-label="Aday"><Link href={`/ik/aday/${row.id}`} onClick={rememberRecruiterScroll}>{row.full_name}</Link><small>{row.email}</small>{repeatBadge(row)}</th><td data-label="Pozisyon">{row.job_title}</td><td data-label="CV uyumu"><span className={`recruiter-score-badge ${scoreTone(row.score)}`} aria-label={`CV uyumu: ${Math.round(row.score)} / 100`}><strong>{Math.round(row.score)}</strong><span> / 100</span></span></td><td data-label="Sınav">{row.exam_score!=null?`${Math.round(row.exam_score)} / 100`:row.exam_status==="started"?"Devam ediyor":row.exam_status==="ready"?"Atandı":row.exam_status==="cancelled"?"İptal edildi":"Sonuç yok"}</td><td data-label="Başvuru"><time dateTime={row.created_at}>{applicationDate(row.created_at)}</time></td><td data-label="Aşama"><StageSelect row={row} onChange={move}/></td></tr>)}</tbody></table></div>}
    <p className="recruiter-footnote">CV uyumu, ilan gereksinimleriyle eşleşmeyi gösterir. Nihai değerlendirme, dayanaklar ve görüşme bilgileriyle birlikte yapılır. Tarihler Türkiye saatine göredir.</p>
  </div>;
}
