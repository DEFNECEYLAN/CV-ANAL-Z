"use client";

import Link from "next/link";
import {JobFacts} from "@/components/JobFacts";
import "@/components/business-features.css";
import {CandidateExamList} from "@/components/CandidateExamList";
import {PositionIcon} from "@/components/PositionIcon";
import "./positions.css";
import { useRouter,useSearchParams } from "next/navigation";
import { Suspense, FormEvent, useEffect, useRef, useState } from "react";
import { useSavedJobControls } from "@/components/useSavedJobControls";
import { JobBasisNotice } from "@/components/JobBasisNotice";
import { AnalysisExplanation } from "@/components/AnalysisExplanation";
import { ScoreRing } from "@/components/ScoreRing";
import { api } from "@/lib/api";
import type { CVDocument, Application, ExamLink, Job, ApplicationDraft } from "@/lib/types";

export default function CandidatePage(){return <Suspense fallback={<p role="status">Pozisyonlar yükleniyor…</p>}><CandidateWorkspace/></Suspense>;}

function CandidateWorkspace() {
  const params=useSearchParams();const requestedJob=params.get("job");const requestedDraft=params.get("taslak");
  const saved=useSavedJobControls();
  const router = useRouter();
  const [draft,setDraft]=useState<ApplicationDraft|null>(null);
  const [coverLetter,setCoverLetter]=useState("");
  const [draftNotice,setDraftNotice]=useState("");
  const [draftLoading,setDraftLoading]=useState(Boolean(requestedDraft));
  const draftRequest=useRef({key:"",id:""});
  const draftSubmission=useRef<{draft:ApplicationDraft;key:string;request_id:string}|null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [jobsLoading,setJobsLoading]=useState(true);
  const [jobsError,setJobsError]=useState("");
  const [query,setQuery]=useState("");
  const [department,setDepartment]=useState("");
  const [level,setLevel]=useState("");
  const [examsLoading,setExamsLoading]=useState(true);
  const [examsError,setExamsError]=useState("");
  const [examRetry,setExamRetry]=useState(0);
  const detailRef=useRef<HTMLElement>(null);
  const [selected, setSelected] = useState<Job | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [cvSource,setCVSource]=useState("upload");
  const [maxFileBytes,setMaxFileBytes]=useState(5*1024*1024);
  const [documents,setDocuments]=useState<CVDocument[]>([]);
  const [libraryCV,setLibraryCV]=useState("");
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<Application | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"" | "exam" | "apply" | "draft">("");
  const [exams, setExams] = useState<ExamLink[]>([]);

  useEffect(() => {
    api.me().then(s => {if(!requestedDraft)setName(s.name); setEmail(s.email);}).catch(() => router.replace("/giris"));
    api.myCVs().then(library=>{setDocuments(library.items);setMaxFileBytes(library.max_file_bytes??5*1024*1024);}).catch((e:Error)=>setError(e.message));
    let active=true;
    api.jobs().then(rows=>{if(!active)return;setJobs(rows);setJobsError("");if(requestedJob){const selectedJob=rows.find(item=>String(item.id)===requestedJob);setSelected(selectedJob||null);if(!selectedJob)setError("Seçtiğiniz ilan şu anda yayında değil. Diğer açık pozisyonları inceleyebilirsiniz.");}}).catch((err:Error)=>{if(active)setJobsError(err.message);}).finally(()=>{if(active)setJobsLoading(false);});
    return()=>{active=false;};
  }, [router,requestedJob,requestedDraft]);

  useEffect(() => {
    if (!email.includes("@")) return;
    let active=true;
    api.examsFor(email).then(rows=>{if(active){setExams(rows);setExamsError("");}}).catch((err:Error)=>{if(active)setExamsError(err.message);}).finally(()=>{if(active)setExamsLoading(false);});
    return()=>{active=false;};
  }, [email,examRetry]);

  useEffect(()=>{
    if(!requestedDraft)return;let active=true;
    const id=Number(requestedDraft);
    if(!Number.isSafeInteger(id)||id<1){queueMicrotask(()=>{if(active){setError("Taslak bağlantısı geçersiz.");setDraftLoading(false);}});return()=>{active=false;};}
    Promise.all([api.draft(id),api.jobs()]).then(([item,positions])=>{if(!active)return;const job=positions.find(row=>row.id===item.job_id);if(!job)throw Error("Taslağın ilanı başvuruya kapalı. Taslaklarım alanından ön yazınıza erişebilirsiniz.");setDraft(item);setSelected(job);setName(item.full_name);setCoverLetter(item.cover_letter);setCVSource(item.cv_id?"library":"upload");setLibraryCV(item.cv_id?String(item.cv_id):"");setDraftNotice(item.job_version!==job.version?"İlan koşulları güncellendi. Yeni koşulları inceleyip taslağı yeniden kaydedin.":"Kaydedilen taslağınıza devam ediyorsunuz.");}).catch((e:Error)=>{if(active)setError(e.message);}).finally(()=>{if(active)setDraftLoading(false);});
    return()=>{active=false;};
  },[requestedDraft]);
  async function persistDraft(){
    if(!selected)throw Error("Önce pozisyon seçin.");
    if(cvSource==="upload"&&file&&file.size>maxFileBytes)throw Error(`CV dosyası ${maxFileBytes/1024/1024} MB sınırını aşıyor.`);
    let cvId=cvSource==="library"&&libraryCV?Number(libraryCV):null;
    if(cvSource==="upload"&&file){const upload=new FormData();upload.set("title",file.name.slice(0,120).padEnd(3," "));upload.set("cv",file);const result=await api.uploadCV(upload);cvId=result.document.id;setDocuments(old=>[result.document,...old.filter(doc=>doc.id!==result.document.id)]);setCVSource("library");setLibraryCV(String(cvId));setFile(null);}
    const body={expected_version:draft?.version??0,job_version:selected.version,cv_id:cvId,full_name:name,cover_letter:coverLetter};const key=JSON.stringify(body);if(draftRequest.current.key!==key)draftRequest.current={key,id:crypto.randomUUID()};
    const result=await api.saveDraft(selected.id,{...body,request_id:draftRequest.current.id});setDraft(result);return result;
  }
  async function saveDraft(){if(busy||draftLoading)return;setBusy("draft");setError("");setDraftNotice("");try{await persistDraft();setDraftNotice("Taslak kaydedildi. Henüz başvuru gönderilmedi.");}catch(e){setError(e instanceof Error?e.message:"Taslak kaydedilemedi.");}finally{setBusy("");}}
  const departments=[...new Set(jobs.map(job=>job.department).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"tr"));
  const levels=[...new Set(jobs.map(job=>job.level).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"tr"));
  const search=query.trim().toLocaleLowerCase("tr");
  const visibleJobs=jobs.filter(job=>(!department||job.department===department)&&(!level||job.level===level)&&(!search||[job.title,job.department,job.location,...job.skills].join(" ").toLocaleLowerCase("tr").includes(search)));
  const filtersActive=Boolean(query||department||level);
  function clearFilters(){setQuery("");setDepartment("");setLevel("");}
  async function refreshJobs(){
    setJobsLoading(true);setJobsError("");
    try{const rows=await api.jobs();setJobs(rows);setSelected(null);setResult(null);setError("");clearFilters();}
    catch(err){setJobsError(err instanceof Error?err.message:"İlanlar alınamadı.");}
    finally{setJobsLoading(false);}
  }
  function chooseJob(job:Job){
    setSelected(job);setResult(null);setError("");setDraft(null);setCoverLetter("");setDraftNotice("");draftSubmission.current=null;
    if(window.matchMedia("(max-width: 900px)").matches)requestAnimationFrame(()=>{detailRef.current?.focus({preventScroll:true});detailRef.current?.scrollIntoView({block:"start",behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});});
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy||draftLoading||!selected || (cvSource==="upload"?!file:!libraryCV)) return;
    if(cvSource==="upload"&&file&&file.size>maxFileBytes){setError(`CV dosyası ${maxFileBytes/1024/1024} MB sınırını aşıyor.`);return;}
    setBusy("apply");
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
      if(draft){
        const currentKey=JSON.stringify([selected.id,name,coverLetter,cvSource,libraryCV,file?.name??""]);
        let submission=draftSubmission.current;
        if(!submission||submission.key!==currentKey){const record=await persistDraft();submission={draft:record,key:JSON.stringify([selected.id,name,coverLetter,record.cv_id?"library":"upload",record.cv_id?String(record.cv_id):"",""]),request_id:crypto.randomUUID()};draftSubmission.current=submission;}
        const result=await api.submitDraft(submission.draft.id,{expected_version:submission.draft.version,job_version:selected.version,request_id:submission.request_id});setResult(result);setDraft(null);setDraftNotice("");
      }else setResult(await api.apply(form));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Başvuru gönderilemedi");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="candidate-positions">
      <header className="positions-heading"><div><p className="eyebrow">ADAY ÇALIŞMA ALANI / POZİSYONLAR</p><h1>Bir sonraki adımınız için rol seçin.</h1><p>İlan koşullarını inceleyin, CV’nizle karşılaştırın ve hazır olduğunuzda başvurun.</p></div><div className="business-header-actions"><Link href="/aday/taslaklar" className="positions-saved-link">Başvuru taslaklarım ↗</Link><Link href="/aday/kaydedilenler" className="positions-saved-link">Kaydettiğim ilanlar ↗</Link></div></header>
      <div className="positions-toolbar" role="search" aria-label="Pozisyon ara ve filtrele">
        <div className="positions-search"><label htmlFor="position-query">Pozisyon veya yetkinlik</label><div><PositionIcon kind="search"/><input id="position-query" type="search" placeholder="Örn. Backend, Python, İstanbul" value={query} onChange={event=>setQuery(event.target.value)}/></div></div>
        <div><label htmlFor="position-department">Departman</label><select id="position-department" value={department} onChange={event=>setDepartment(event.target.value)}><option value="">Tüm departmanlar</option>{departments.map(value=><option key={value}>{value}</option>)}</select></div>
        <div><label htmlFor="position-level">Deneyim seviyesi</label><select id="position-level" value={level} onChange={event=>setLevel(event.target.value)}><option value="">Tüm seviyeler</option>{levels.map(value=><option key={value}>{value}</option>)}</select></div>
      </div>
      <div className="positions-workspace">
        <section className="positions-list-section" aria-label="Açık pozisyonlar" aria-busy={jobsLoading}>
          <div className="positions-list-heading"><p role="status">{jobsLoading?"İlanlar yükleniyor…":jobsError?"İlan listesi güncellenemedi":<><strong>{visibleJobs.length}</strong> açık pozisyon{filtersActive&&<span> / {jobs.length} ilan içinde</span>}</>}</p><button type="button" onClick={()=>void refreshJobs()} disabled={jobsLoading}><PositionIcon kind="refresh"/>{jobsLoading?"Yükleniyor…":"İlan listesini yenile"}</button></div>
          {filtersActive&&<div className="positions-filter-summary"><span>Arama ve filtreler uygulanıyor.</span><button type="button" onClick={clearFilters}>Filtreleri temizle</button></div>}
          {jobsError&&<p role="alert" className="positions-alert">{jobsError}</p>}
          {saved.error&&<div className="position-save-error" role="alert"><p>{saved.error}</p><button type="button" onClick={saved.reload}>Kayıt durumunu yenile</button></div>}
          {saved.notice&&<p role="status" className="review-success">{saved.notice}</p>}
          {error&&!selected&&<p role="alert" className="positions-alert">{error}</p>}
          {!jobsLoading&&!jobsError&&jobs.length===0&&<div className="positions-list-empty"><PositionIcon kind="role"/><h2>Şu anda açık pozisyon bulunmuyor.</h2><p>Yeni ilanlar yayımlandığında burada listelenecek. CV’nizi bu sırada hazırlayabilirsiniz.</p><Link href="/aday/cvler">CV kütüphaneme git <span aria-hidden="true">↗</span></Link></div>}
          {!jobsLoading&&jobs.length>0&&visibleJobs.length===0&&<div className="positions-list-empty"><PositionIcon kind="search"/><h2>Aramanızla eşleşen ilan bulunamadı.</h2><p>Farklı bir pozisyon veya yetkinlik arayın ya da filtreleri temizleyin.</p><button type="button" onClick={clearFilters}>Tüm ilanları göster</button></div>}
          <div className="positions-job-list">
            {visibleJobs.map(job=><article key={job.id} className="position-card" aria-label={job.title} data-selected={selected?.id===job.id}>
              <button type="button" onClick={()=>chooseJob(job)} className="position-card-open" aria-pressed={selected?.id===job.id} aria-controls="position-detail">
                <div className="positions-card-top"><span className="positions-small-icon"><PositionIcon kind="role"/></span><span className="positions-level">{job.level}</span>{selected?.id===job.id&&<span className="positions-selected">Seçili ilan</span>}</div>
                <h2>{job.title}</h2><p className="positions-job-meta">{job.department} · {job.location}</p>
                <p className="positions-job-excerpt">{job.description}</p>
                <div className="positions-skills">{job.skills.slice(0,5).map(skill=><span key={skill}>{skill}</span>)}{job.skills.length>5&&<span>+{job.skills.length-5} yetkinlik</span>}</div>
                <span className="positions-card-action">{selected?.id===job.id?"İlan detayları açık":"Pozisyonu incele"}<PositionIcon kind="arrow"/></span>
              </button>
              <div className="position-card-footer"><button type="button" aria-pressed={saved.ids?.has(job.id)||false} disabled={saved.loading||!saved.ids||saved.pendingJob!==null} onClick={()=>void saved.toggle(job.id)}>{saved.pendingJob===job.id?"Kaydediliyor…":saved.ids?.has(job.id)?"Kaydı kaldır":"İlanı kaydet"}</button><span>{saved.ids?.has(job.id)?"Takip listenizde":"Başvurmadan önce inceleyin"}</span></div>
            </article>)}
          </div>
        </section>
        <div className="positions-detail-column">
        <section id="position-detail" className="positions-detail" ref={detailRef} tabIndex={-1} aria-label="Pozisyon detayları">
          {!selected&&<div className="positions-detail-empty"><span className="positions-detail-kicker">İLAN DETAYLARI</span><div className="positions-empty-document" aria-hidden="true"><PositionIcon kind="document"/><span/><span/><span/></div><h2>Önce size uygun rolü bulun.</h2><p>Bir ilan seçtiğinizde gereksinimleri ve başvuru seçenekleri burada açılır.</p><ol><li><span>01</span>Pozisyonun koşullarını inceleyin.</li><li><span>02</span>CV’nizi seçin veya yükleyin.</li><li><span>03</span>Analiz sonucuyla başvurunuzu takip edin.</li></ol><Link href="/aday/analiz">Başvurmadan CV analizi <PositionIcon kind="arrow"/></Link></div>}
          {selected && !result && (
            <form onSubmit={submit} className="positions-application-form">
              <p className="eyebrow">SEÇTİĞİNİZ POZİSYON</p><h2 className="font-display text-3xl">{selected.title}</h2><p className="positions-detail-meta">{selected.department} · {selected.location} · {selected.level}</p>
              <JobFacts job={selected}/><p className="mt-3 text-sm leading-relaxed text-muted">{selected.description}</p>
              {selected.skills.length>0&&<div className="positions-detail-skills"><p>Aranan yetkinlikler</p><ul>{selected.skills.map(skill=><li key={skill}>{skill}</li>)}</ul></div>}
              {(selected.preferred_skills??[]).length>0&&<div className="positions-detail-skills"><p>Tercih edilen yetkinlikler</p><ul>{selected.preferred_skills!.map(skill=><li key={skill}>{skill}</li>)}</ul></div>}
              <label className="mt-5 block text-sm" htmlFor="name">
                Ad soyad
              </label>
              <input
                id="name"
                value={name}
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
                onChange={(event) => setEmail(event.target.value)}
                className="mt-2 w-full rounded-2xl border border-line bg-paper px-4 py-3 outline-none focus:border-pine"
                required
              />
              <button
                type="button"
                disabled={busy !== ""}
                onClick={() => {
                  setBusy("exam");
                  setError("");
                  api
                    .startSelfExam(selected.id, name, email)
                    .then((paper) => router.push(`/sinav/${paper.id}`))
                    .catch((err: Error) => {
                      setError(err.message);
                      setBusy("");
                    });
                }}
                className="positions-assessment-button"
              >
                {busy === "exam" ? "Sınav hazırlanıyor…" : "Mesleki değerlendirmeye geç"}
              </button>
              <p className="mt-6 text-sm text-muted">Bu pozisyona başvurmak için özgeçmişinizi yükleyin. Belgeniz analiz ve başvurunuzun değerlendirilmesi amacıyla işlenir. Gereksiz kişisel bilgileri belgenizden çıkarın.</p>
              <label htmlFor="cv-source" className="mt-4 block text-sm">Özgeçmiş kaynağı</label><select id="cv-source" value={cvSource} onChange={e=>setCVSource(e.target.value)} className="mt-2 w-full border border-line bg-paper px-3 py-2 text-sm"><option value="upload">Yeni dosya yükle</option><option value="library">CV kütüphanemden seç</option></select>
              {cvSource==="library"?<div><label htmlFor="application-library-cv" className="mt-4 block text-sm">Kayıtlı CV</label><select id="application-library-cv" value={libraryCV} onChange={e=>setLibraryCV(e.target.value)} required className="mt-2 w-full border border-line bg-paper px-3 py-2 text-sm"><option value="">Bir CV seçin</option>{documents.map(doc=><option key={doc.id} value={doc.id}>{doc.title} · {doc.filename}</option>)}</select>{documents.length===0&&<Link href="/aday/cvler" className="mt-3 block text-xs text-pine underline">Önce CV kütüphanenize belge ekleyin.</Link>}</div>:<>
              <label className="mt-4 block text-sm" htmlFor="cv">
                Özgeçmiş (PDF, DOCX, TXT)
              </label>
              <input
                id="cv"
                type="file"
                accept=".pdf,.docx,.txt,application/pdf"
                onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                className="mt-2 block w-full text-sm"
                required
              />
              </>}
              {cvSource==="upload"&&<p className="business-help">En fazla {maxFileBytes/1024/1024} MB büyüklüğünde PDF, DOCX veya TXT yükleyin.</p>}<label htmlFor="application-letter" className="mt-4 block text-sm">Ön yazı (isteğe bağlı)</label><textarea id="application-letter" value={coverLetter} onChange={e=>setCoverLetter(e.target.value)} rows={5} maxLength={6000} className="mt-2 w-full border border-line bg-paper p-3 text-sm"/><p className="business-help">Bu pozisyona ilginizi ve katkınızı anlatın. Taslak kaydettiğinizde CV dosyanız kütüphanenizde saklanır; başvuru için ayrıca gönderim yapmanız gerekir.</p><div className="business-draft-actions"><button type="button" disabled={busy!==""||draftLoading} onClick={()=>void saveDraft()}>{busy==="draft"?"Kaydediliyor…":"Başvuruyu taslak olarak kaydet"}</button><Link href="/aday/taslaklar">Taslaklarımı aç ↗</Link></div>{draftLoading&&<p role="status">Taslak yükleniyor…</p>}{draftNotice&&<p role="status" className="business-notice">{draftNotice}</p>}
              {error && <p role="alert" className="mt-4 text-sm text-coral">{error}</p>}
              <button
                type="submit"
                disabled={busy !== ""||draftLoading}
                className="mt-6 w-full rounded-full bg-pine py-3 text-white hover:bg-pine-dark disabled:opacity-60"
              >
                {busy === "apply" ? "CV okunuyor…" : "Analiz et ve başvur"}
              </button>
            </form>
          )}
          {result && (
            <div className="positions-analysis-result">
              <div className="flex items-center gap-4">
                <ScoreRing score={result.score} />
                <div>
                  <p className="text-sm text-muted">{result.job_title}</p>
                  <h2 className="font-display text-3xl">Uyum puanı hazır</h2>
                </div>
              </div>
              <p className="mt-4 text-sm leading-relaxed">{result.summary}</p>
              <Link href={`/aday/basvurular/${result.id}`} className="candidate-detail-link">Kaydedilen başvuruyu takip et ↗</Link>
              <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-2xl bg-paper p-3">
                  <dt className="text-muted">Yetkinlik</dt>
                  <dd className="font-display text-2xl">{result.skill_score}</dd>
                </div>
                <div className="rounded-2xl bg-paper p-3">
                  <dt className="text-muted">Metin benzerliği</dt>
                  <dd className="font-display text-2xl">{result.semantic_score}</dd>
                </div>
              </dl>
              <div className="mt-4 flex flex-wrap gap-2">
                {result.matched_skills.map((skill) => (
                  <span key={skill} className="rounded-full bg-sand px-3 py-1 text-sm">
                    {skill}
                  </span>
                ))}
                {result.missing_skills.map((skill) => (
                  <span key={skill} className="rounded-full border border-dashed border-coral px-3 py-1 text-sm text-coral">
                    {skill}
                  </span>
                ))}
              </div>
              {result.job_basis&&<JobBasisNotice basis={result.job_basis}/>}
              {result.explanation && <AnalysisExplanation report={result.explanation} />}
              <button
                type="button"
                onClick={() => setResult(null)}
                className="mt-6 text-sm underline"
              >
                Özgeçmişi yeniden değerlendir
              </button>
            </div>
          )}
        </section>
        <CandidateExamList exams={exams} loading={examsLoading} error={examsError} onRetry={()=>{setExamsLoading(true);setExamsError("");setExamRetry(value=>value+1);}}/>
        </div>
      </div>
    </div>
  );
}
