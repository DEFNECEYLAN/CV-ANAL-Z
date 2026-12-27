"use client";
import {matchesPosition,positionOptions,positionLevelLabel} from "@/lib/position-filters";
import {personName} from "@/lib/person-name";

import Link from "next/link";
import {useWorkspaceSession} from "@/components/WorkspaceSession";
import {WorkflowSteps} from "@/components/WorkflowSteps";
import {JobFacts} from "@/components/JobFacts";
import "@/components/business-features.css";
import {PositionIcon} from "@/components/PositionIcon";
import "./positions.css";
import { useSearchParams } from "next/navigation";
import { Suspense, FormEvent, useEffect, useRef, useState } from "react";
import { JobBasisNotice } from "@/components/JobBasisNotice";
import { AnalysisExplanation } from "@/components/AnalysisExplanation";
import { ScoreRing } from "@/components/ScoreRing";
import { api,apiSnapshot } from "@/lib/api";
import type { CVDocument, Application, Job, PrivateCVAnalysis } from "@/lib/types";

export default function CandidatePage(){return <Suspense fallback={<p role="status">Pozisyonlar yükleniyor…</p>}><CandidateWorkspace/></Suspense>;}

function CandidateWorkspace() {
  const session=useWorkspaceSession();
  const params=useSearchParams();const requestedJob=params.get("job");
  const [coverLetter,setCoverLetter]=useState("");
  const [jobs, setJobs] = useState<Job[]>(()=>apiSnapshot<Job[]>("/jobs")??[]);
  const [jobsLoading,setJobsLoading]=useState(()=>!apiSnapshot<Job[]>("/jobs"));
  const [jobsError,setJobsError]=useState("");
  const [query,setQuery]=useState("");
  const [department,setDepartment]=useState("");
  const [level,setLevel]=useState("");
  const detailRef=useRef<HTMLElement>(null);
  const headingRef=useRef<HTMLHeadingElement>(null);
  const errorRef=useRef<HTMLParagraphElement>(null);
  const previousView=useRef("1:");
  const [selected, setSelected] = useState<Job | null>(null);
  const [name, setName] = useState(session.name);
  const email=session.email;
  const [cvSource,setCVSource]=useState("upload");
  const [maxFileBytes,setMaxFileBytes]=useState(5*1024*1024);
  const [documents,setDocuments]=useState<CVDocument[]>([]);
  const [libraryLoading,setLibraryLoading]=useState(true);
  const [libraryError,setLibraryError]=useState("");
  const [libraryRetry,setLibraryRetry]=useState(0);
  const [libraryCV,setLibraryCV]=useState("");
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<Application | null>(null);
  const [analysis,setAnalysis]=useState<PrivateCVAnalysis|null>(null);
  const [step,setStep]=useState(1);
  const actionLock=useRef(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"" | "apply" | "analyze">("");

  useEffect(()=>{
    let active=true;
    api.myCVs().then(library=>{if(active){setDocuments(library.items);setMaxFileBytes(library.max_file_bytes??5*1024*1024);setLibraryError("");}}).catch((e:Error)=>{if(active)setLibraryError(e.message);}).finally(()=>{if(active)setLibraryLoading(false);});
    return()=>{active=false;};
  },[libraryRetry]);
  useEffect(()=>{
    const view=`${step}:${selected?.id??""}`;
    if(previousView.current===view)return;
    previousView.current=view;
    const frame=requestAnimationFrame(()=>{if(errorRef.current){errorRef.current.focus();return;}headingRef.current?.focus({preventScroll:true});window.scrollTo({top:0,left:0,behavior:"instant"});});
    return()=>cancelAnimationFrame(frame);
  },[step,selected?.id]);
  useEffect(()=>{if(!error)return;const frame=requestAnimationFrame(()=>errorRef.current?.focus());return()=>cancelAnimationFrame(frame);},[error]);
  function retryLibrary(){setLibraryLoading(true);setLibraryError("");setLibraryRetry(value=>value+1);}
  function fileProblem(candidate:File){
    if(!/\.(pdf|docx|txt)$/i.test(candidate.name))return "PDF, DOCX veya TXT biçiminde bir CV seçin.";
    if(candidate.size===0)return "Seçtiğiniz dosya boş. Metin içeren bir CV seçin.";
    if(candidate.size>maxFileBytes)return `CV dosyası ${maxFileBytes/1024/1024} MB sınırını aşıyor.`;
    return "";
  }

  useEffect(() => {
    let active=true;
    api.jobs().then(rows=>{if(!active)return;setJobs(rows);setJobsError("");if(requestedJob){const selectedJob=rows.find(item=>String(item.id)===requestedJob);setSelected(selectedJob||null);if(selectedJob)setStep(2);if(!selectedJob)setError("Seçtiğiniz ilan şu anda yayında değil. Diğer açık pozisyonları inceleyebilirsiniz.");}}).catch((err:Error)=>{if(active)setJobsError(err.message);}).finally(()=>{if(active)setJobsLoading(false);});
    return()=>{active=false;};
  }, [requestedJob]);

  const departments=positionOptions(jobs,"department",jobs.filter(job=>matchesPosition(job,{query,level})));
  const levels=positionOptions(jobs,"level",jobs.filter(job=>matchesPosition(job,{query,department})));
  const visibleJobs=jobs.filter(job=>matchesPosition(job,{query,department,level}));
  const filtersActive=Boolean(query.trim()||department||level);
  const filterSummary=[query.trim()?`Arama: ${query.trim()}`:"",department?`Departman: ${department}`:"",level?`Seviye: ${positionLevelLabel(level)}`:""].filter(Boolean).join(" · ");
  const filtersLoading=jobsLoading&&jobs.length===0;
  function clearFilters(){setQuery("");setDepartment("");setLevel("");}
  async function refreshJobs(){
    setJobsLoading(true);setJobsError("");
    try{const rows=await api.jobs({fresh:true});setJobs(rows);setSelected(null);setResult(null);setAnalysis(null);setStep(1);setError("");clearFilters();}
    catch(err){setJobsError(err instanceof Error?err.message:"İlanlar alınamadı.");}
    finally{setJobsLoading(false);}
  }
  function chooseJob(job:Job){
    if(busy||actionLock.current)return;
    setSelected(job);setResult(null);setAnalysis(null);setStep(2);setError("");setCoverLetter("");
  }

  function backTo(value:number){if(busy||actionLock.current)return;setStep(value);setError("");if(value<3){setAnalysis(null);setResult(null);}}
  async function analyze(event:FormEvent){
    event.preventDefault();if(!selected||busy||actionLock.current)return;
    if(cvSource==="upload"&&(!file||fileProblem(file))){setError(file?fileProblem(file):"Analiz için bir CV dosyası seçin.");return;}
    if(cvSource==="library"&&(libraryLoading||libraryError)){setError("Kayıtlı CV’ler yüklenemedi. Yeniden deneyin veya yeni dosya yükleyin.");return;}
    if(cvSource==="library"&&!libraryCV){setError("Analiz edilecek CV’yi seçin.");return;}
    actionLock.current=true;setBusy("analyze");setError("");
    try{
      let id=Number(libraryCV);
      if(cvSource==="upload"&&file){const body=new FormData();body.set("title",file.name.slice(0,120).padEnd(3," "));body.set("cv",file);const uploaded=await api.uploadCV(body);id=uploaded.document.id;setDocuments(old=>[uploaded.document,...old.filter(doc=>doc.id!==id)]);setLibraryCV(String(id));setCVSource("library");setFile(null);}
      const report=await api.analyzeCV(id,selected.id,selected.version);setAnalysis(report);setStep(3);setResult(null);
    }catch(e){setError(e instanceof Error?e.message:"Analiz tamamlanamadı.");}
    finally{actionLock.current=false;setBusy("");}
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!analysis||busy||actionLock.current||!selected || (cvSource==="upload"?!file:!libraryCV)) return;
    if(cvSource==="upload"&&file&&file.size>maxFileBytes){setError(`CV dosyası ${maxFileBytes/1024/1024} MB sınırını aşıyor.`);return;}
    actionLock.current=true;setBusy("apply");
    setError("");
    const form = new FormData();
    form.set("job_id", String(selected.id));
    form.set("job_version",String(selected.version));
    form.set("full_name", name);
    form.set("email", email);
    form.set("cover_letter",coverLetter);
    if(cvSource==="upload"&&file)form.set("cv",file);
    else form.set("cv_id",libraryCV);
    try {
      setResult(await api.apply(form));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Başvuru gönderilemedi");
    } finally {
      actionLock.current=false;
      setBusy("");
    }
  }

  return (
    <div className="candidate-positions">
      <WorkflowSteps steps={[{label:"Pozisyonunu seç"},{label:"CV’ni seç"},{label:"Sonucunu gör"}]} current={step} onSelect={backTo}/>
      <header className="positions-heading"><div><p className="eyebrow">ADAY ÇALIŞMA ALANI / POZİSYONLAR</p><h1 ref={headingRef} tabIndex={-1}>{step===1?"Size uygun pozisyonu seçin.":step===2?"CV’nizi seçin, uyumunuzu görün.":"Sonucunuz ve sıradaki adımınız."}</h1><p>{step===1?"Hedefinizdeki rolü seçerek başlayın.":step===2?"Analiz başvuru göndermez. Sonucu gördükten sonra karar verebilirsiniz.":"CV’nizde eşleşen yetkinlikleri ve gelişim alanlarınızı inceleyin."}</p></div></header>
      {step===1&&<div className="positions-toolbar" role="search" aria-label="Pozisyon ara ve filtrele">
        <div className="positions-search"><label htmlFor="position-query">Pozisyon veya yetkinlik</label><div><PositionIcon kind="search"/><input id="position-query" type="search" placeholder="Pozisyon, şehir veya yetkinlik arayın" maxLength={160} disabled={filtersLoading} aria-controls="positions-job-list" value={query} onChange={event=>setQuery(event.target.value)}/></div></div>
        <div><label htmlFor="position-department">Departman</label><select id="position-department" disabled={filtersLoading} aria-controls="positions-job-list" value={department} onChange={event=>setDepartment(event.target.value)}><option value="">Tüm departmanlar ({departments.reduce((sum,item)=>sum+item.count,0)})</option>{departments.map(item=><option key={item.value} value={item.value}>{item.label} ({item.count})</option>)}</select></div>
        <div><label htmlFor="position-level">Deneyim seviyesi</label><select id="position-level" disabled={filtersLoading} aria-controls="positions-job-list" value={level} onChange={event=>setLevel(event.target.value)}><option value="">Tüm seviyeler ({levels.reduce((sum,item)=>sum+item.count,0)})</option>{levels.map(item=><option key={item.value} value={item.value}>{item.label} ({item.count})</option>)}</select></div>
      </div>
      }
      {jobsError&&step!==1&&<p role="alert" className="positions-alert">{jobsError}</p>}
      <div className="positions-workspace" data-flow-step={step}>
        {step===1&&<section className="positions-list-section" aria-label="Açık pozisyonlar" aria-busy={jobsLoading}>
          <div className="positions-list-heading"><p role="status">{jobsLoading?"İlanlar yükleniyor…":jobsError?"İlan listesi güncellenemedi":<><strong>{visibleJobs.length}</strong> açık pozisyon{filtersActive&&<span> / {jobs.length} ilan içinde</span>}</>}</p><button type="button" onClick={()=>void refreshJobs()} disabled={jobsLoading}><PositionIcon kind="refresh"/>{jobsLoading?"Yükleniyor…":"İlan listesini yenile"}</button></div>
          {filtersActive&&<div className="positions-filter-summary"><span>{filterSummary}</span><button type="button" onClick={clearFilters}>Filtreleri temizle</button></div>}
          {jobsError&&<p role="alert" className="positions-alert">{jobsError}</p>}
          {error&&!selected&&<p role="alert" className="positions-alert">{error}</p>}
          {!jobsLoading&&!jobsError&&jobs.length===0&&<div className="positions-list-empty"><PositionIcon kind="role"/><h2>Şu anda açık pozisyon bulunmuyor.</h2><p>Yeni ilanlar yayımlandığında burada listelenecek. CV’nizi bu sırada hazırlayabilirsiniz.</p><Link href="/aday/cvler">CV kütüphaneme git <span aria-hidden="true">↗</span></Link></div>}
          {!jobsLoading&&jobs.length>0&&visibleJobs.length===0&&<div className="positions-list-empty"><PositionIcon kind="search"/><h2>Aramanızla eşleşen ilan bulunamadı.</h2><p>Farklı bir pozisyon veya yetkinlik arayın ya da filtreleri temizleyin.</p><button type="button" onClick={clearFilters}>Tüm ilanları göster</button></div>}
          <div id="positions-job-list" className="positions-job-list">
            {visibleJobs.map(job=><article key={job.id} className="position-card" aria-label={job.title} data-selected={selected?.id===job.id}>
              <button type="button" onClick={()=>chooseJob(job)} className="position-card-open" aria-pressed={selected?.id===job.id} aria-controls="position-detail">
                <div className="positions-card-top"><span className="positions-small-icon"><PositionIcon kind="role"/></span><span className="positions-level">{positionLevelLabel(job.level)}</span>{selected?.id===job.id&&<span className="positions-selected">Seçili ilan</span>}</div>
                <h2>{job.title}</h2><p className="positions-job-meta">{job.department} · {job.location}</p>
                <p className="positions-job-excerpt">{job.description}</p>
                <div className="positions-skills">{job.skills.slice(0,5).map(skill=><span key={skill}>{skill}</span>)}{job.skills.length>5&&<span>+{job.skills.length-5} yetkinlik</span>}</div>
                <span className="positions-card-action">{selected?.id===job.id?"Bu pozisyonla devam et":"Pozisyonu seç"}<PositionIcon kind="arrow"/></span>
              </button>
            </article>)}
          </div>
        </section>
        }
        <div className="positions-detail-column">
        <section id="position-detail" className="positions-detail" ref={detailRef} tabIndex={-1} aria-label="Pozisyon detayları">
          {step===1&&<div className="positions-detail-empty"><span className="positions-detail-kicker">İLAN DETAYLARI</span><div className="positions-empty-document" aria-hidden="true"><PositionIcon kind="document"/><span/><span/><span/></div><h2>Önce size uygun rolü bulun.</h2><p>Bir ilan seçtiğinizde gereksinimleri ve başvuru seçenekleri burada açılır.</p><ol><li><span>01</span>Pozisyonun koşullarını inceleyin.</li><li><span>02</span>CV’nizi seçin veya yükleyin.</li><li><span>03</span>Sonucu görün, ardından başvurunuza karar verin.</li></ol></div>}
          {selected && step===2 && (
            <form onSubmit={analyze} className="positions-application-form" aria-busy={busy!==""}>
              <fieldset className="positions-form-fields" disabled={busy!==""}>
              <button type="button" className="flow-back" onClick={()=>backTo(1)}>← Pozisyonlara dön</button>
              <p className="eyebrow">SEÇTİĞİNİZ POZİSYON</p><h2 className="font-display text-3xl">{selected.title}</h2><p className="positions-detail-meta">{selected.department} · {selected.location} · {positionLevelLabel(selected.level)}</p>
              <JobFacts job={selected}/><details className="flow-secondary"><summary>İlan koşullarını incele</summary><button type="button" className="flow-back" onClick={()=>void refreshJobs()} disabled={jobsLoading}>İlan listesini yenile</button><p className="positions-description mt-3 text-sm leading-relaxed text-muted">{selected.description}</p>
              {selected.skills.length>0&&<div className="positions-detail-skills"><p>Aranan yetkinlikler</p><ul>{selected.skills.map(skill=><li key={skill}>{skill}</li>)}</ul></div>}
              {(selected.preferred_skills??[]).length>0&&<div className="positions-detail-skills"><p>Tercih edilen yetkinlikler</p><ul>{selected.preferred_skills!.map(skill=><li key={skill}>{skill}</li>)}</ul></div>}
              </details>
              <div className="positions-cv-intro"><h3>Analiz edilecek CV</h3><p>Yeni dosya yükleyin veya kayıtlı CV’nizi kullanın. Yüklediğiniz dosya kütüphanenizde saklanır.</p></div>
              <label htmlFor="cv-source" className="mt-4 block text-sm">Özgeçmiş kaynağı</label><select id="cv-source" value={cvSource} onChange={e=>{setCVSource(e.target.value);setError("");}} className="mt-2 w-full border border-line bg-paper px-3 py-2 text-sm"><option value="upload">Yeni dosya yükle</option><option value="library">CV kütüphanemden seç</option></select>
              {cvSource==="library"?<div aria-busy={libraryLoading}><label htmlFor="application-library-cv" className="mt-4 block text-sm">Kayıtlı CV</label><select id="application-library-cv" disabled={libraryLoading||!!libraryError} value={libraryCV} onChange={e=>setLibraryCV(e.target.value)} required className="mt-2 w-full border border-line bg-paper px-3 py-2 text-sm"><option value="">{libraryLoading?"CV’ler yükleniyor…":"Bir CV seçin"}</option>{documents.map(doc=><option key={doc.id} value={doc.id}>{doc.title} · {doc.filename}</option>)}</select>{libraryLoading&&<p role="status" className="business-help">Kayıtlı CV’leriniz yükleniyor…</p>}{libraryError&&<div className="positions-library-error" role="alert"><p>{libraryError}</p><button type="button" onClick={retryLibrary}>CV listesini yeniden yükle</button></div>}{!libraryLoading&&!libraryError&&documents.length===0&&<p className="business-help">Henüz kayıtlı CV’niz yok. Özgeçmiş kaynağından “Yeni dosya yükle” seçeneğini kullanarak buradan devam edebilirsiniz.</p>}</div>:<>
              <label className="mt-4 block text-sm" htmlFor="cv">
                Özgeçmiş (PDF, DOCX, TXT)
              </label>
              <input
                id="cv"
                type="file"
                accept=".pdf,.docx,.txt,application/pdf"
                aria-describedby="cv-help cv-selection"
                onChange={(event) => {const next=event.target.files?.[0]??null;const issue=next?fileProblem(next):"";setFile(issue?null:next);setError(issue);if(issue)event.currentTarget.value="";}}
                className="mt-2 block w-full text-sm"
                required={!file}
              />
              </>}
              {cvSource==="upload"&&<p id="cv-help" className="business-help">En fazla {maxFileBytes/1024/1024} MB. Metin içeren PDF, DOCX veya TXT kullanın.</p>}<p id="cv-selection" className="positions-cv-selection" role="status">{cvSource==="upload"?(file?`Seçilen dosya: ${file.name} · ${file.size<1024?`${file.size} bayt`:`${(file.size/1024).toLocaleString("tr-TR",{maximumFractionDigits:1})} KB`}`:"Henüz dosya seçilmedi."):(libraryCV?`Seçilen CV: ${documents.find(doc=>String(doc.id)===libraryCV)?.filename??"Kayıtlı CV"}`:"")}</p>
              {error && <p ref={errorRef} tabIndex={-1} role="alert" className="positions-flow-error">{error}</p>}
              <button
                type="submit"
                disabled={busy !== ""||(cvSource==="library"&&(libraryLoading||!!libraryError||documents.length===0))}
                className="flow-primary mt-6 w-full"
              >
                {busy === "analyze" ? "CV analiz ediliyor…" : "Analiz sonucunu gör"}
              </button>
              <p role="status" className="positions-analysis-status">{busy==="analyze"?"CV’niz işleniyor. Bu işlem tamamlandığında sonucunuz açılacak.":"Sonucu gördükten sonra başvuru gönderip göndermeyeceğinize siz karar verirsiniz."}</p>
              <details className="flow-secondary"><summary>Ön yazı (isteğe bağlı)</summary><label htmlFor="application-letter" className="mt-4 block text-sm">Ön yazı</label><textarea id="application-letter" value={coverLetter} onChange={e=>setCoverLetter(e.target.value)} rows={5} maxLength={6000} className="mt-2 w-full border border-line bg-paper p-3 text-sm"/><p className="business-help">Bu pozisyona ilginizi ve katkınızı anlatın. Ön yazınız yalnızca başvuruyu gönderdiğinizde İK ekibiyle paylaşılır.</p></details>
              <details className="flow-secondary"><summary>Başvuru bilgilerim</summary>
              <label className="mt-5 block text-sm" htmlFor="name">
                Ad soyad
              </label>
              <input
                id="name"
                value={name}
                onBlur={()=>setName(personName(name))}
                onChange={(event) => setName(event.target.value)}
                className="mt-2 w-full rounded-2xl border border-line bg-paper px-4 py-3 outline-none focus:border-pine"
                required
              />
              <label className="mt-4 block text-sm" htmlFor="mail">
                E-posta
              </label>
              <input
                readOnly
                id="mail"
                type="email"
                value={email}
                className="mt-2 w-full rounded-2xl border border-line bg-paper px-4 py-3 outline-none focus:border-pine"
                required
              />
              </details>
              </fieldset>
            </form>
          )}
          {step===3&&analysis&&<section className="flow-result" aria-label="Başvurmadan analiz sonucu">
            <button type="button" className="flow-back" disabled={busy!==""} onClick={()=>backTo(2)}>← CV seçimine dön</button>
            <header><div aria-hidden="true"><ScoreRing score={analysis.score}/></div><div><p className="eyebrow">CV & POZİSYON EŞLEŞMESİ</p><h2>Analiziniz hazır</h2><p className="positions-score-label">CV uyum puanı: {analysis.score} / 100</p><p>{analysis.job_basis.title} · {analysis.cv_title}</p></div></header>
            <p className="flow-result-summary">{analysis.summary}</p><p>Bu puan CV metni ile ilan gereksinimlerinin eşleşmesini gösterir; işe kabul olasılığı değildir.</p>
            <div className="flow-result-skills"><div><h3>CV’nizde eşleşen yetkinlikler</h3>{analysis.matched_skills.length?<ul>{analysis.matched_skills.map(skill=><li key={skill}>{skill}</li>)}</ul>:<p>İlan gereksinimleri için metinsel eşleşme bulunamadı.</p>}</div><div><h3>CV’de kanıt bulunamayan yetkinlikler</h3>{analysis.missing_skills.length?<ul>{analysis.missing_skills.map(skill=><li key={skill}>{skill}</li>)}</ul>:<p>{analysis.explanation.required_count?"Aranan tüm yetkinlikler için metinsel eşleşme bulundu.":"Bu ilanda yetkinlik gereksinimi tanımlanmamış."}</p>}</div></div>

            {result?<div className="flow-receipt" role="status"><h3>Başvurunuz kaydedildi.</h3><Link href={`/aday/basvurular/${result.id}`}>Kaydedilen başvuruyu takip et ↗</Link></div>:<form className="flow-apply" onSubmit={submit} aria-label="Analiz edilen CV ile başvur"><h3>Bu pozisyon için hazırsanız başvurun.</h3><p>Henüz başvuru gönderilmedi. Onayladığınızda seçtiğiniz CV ve bilgiler İK ekibine iletilir.</p><details className="flow-secondary"><summary>Ad soyad ve ön yazıyı düzenle</summary><label htmlFor="result-name">Ad soyad</label><input id="result-name" disabled={busy!==""} required minLength={3} maxLength={160} value={name} onBlur={()=>setName(personName(name))} onChange={e=>setName(e.target.value)}/><label htmlFor="result-letter">Ön yazı (isteğe bağlı)</label><textarea id="result-letter" disabled={busy!==""} rows={3} maxLength={6000} value={coverLetter} onChange={e=>setCoverLetter(e.target.value)}/></details><button type="submit" className="flow-primary" disabled={busy!==""}>{busy==="apply"?"Gönderiliyor…":"Başvuruyu gönder"} <span aria-hidden>↗</span></button></form>}
            {error&&<p ref={errorRef} tabIndex={-1} role="alert" className="positions-flow-error">{error}</p>}
            <details className="flow-secondary"><summary>Analizin dayanakları ve ayrıntılar</summary><aside className="positions-result-guidance" aria-label="Sonraki adım önerisi"><h3>Sonucunuzu nasıl kullanabilirsiniz?</h3><p>{analysis.missing_skills.length?"Listede kanıt bulunmaması, o beceriye sahip olmadığınız anlamına gelmez. Varsa ilgili deneyiminizi veya projenizi CV’nizde somutlaştırıp yeniden analiz edebilirsiniz.":"Eşleşmeleri aşağıdaki analiz ayrıntılarından inceleyin. Metinsel eşleşme, yetkinlik düzeyini tek başına doğrulamaz."}</p></aside><JobBasisNotice basis={analysis.job_basis}/><AnalysisExplanation report={analysis.explanation}/></details>
          </section>}
        </section>
        </div>
      </div>
    </div>
  );
}
