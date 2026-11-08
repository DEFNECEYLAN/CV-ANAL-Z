"use client";

import Link from "next/link";
import { useRouter,useSearchParams } from "next/navigation";
import { Suspense, FormEvent, useEffect, useState } from "react";
import { useSavedJobControls } from "@/components/useSavedJobControls";
import { JobBasisNotice } from "@/components/JobBasisNotice";
import { AnalysisExplanation } from "@/components/AnalysisExplanation";
import { ScoreRing } from "@/components/ScoreRing";
import { api } from "@/lib/api";
import type { CVDocument, Application, ExamLink, Job } from "@/lib/types";

export default function CandidatePage(){return <Suspense fallback={<p role="status">Pozisyonlar yükleniyor…</p>}><CandidateWorkspace/></Suspense>;}

function CandidateWorkspace() {
  const params=useSearchParams();const requestedJob=params.get("job");
  const saved=useSavedJobControls();
  const router = useRouter();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [selected, setSelected] = useState<Job | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [cvSource,setCVSource]=useState("upload");
  const [documents,setDocuments]=useState<CVDocument[]>([]);
  const [libraryCV,setLibraryCV]=useState("");
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<Application | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"" | "exam" | "apply">("");
  const [exams, setExams] = useState<ExamLink[]>([]);

  useEffect(() => {
    api.me().then(s => {setName(s.name); setEmail(s.email);}).catch(() => router.replace("/giris"));
    api.myCVs().then(library=>setDocuments(library.items)).catch((e:Error)=>setError(e.message));
    api.jobs().then(rows=>{setJobs(rows);if(requestedJob){const selectedJob=rows.find(item=>String(item.id)===requestedJob);setSelected(selectedJob||null);if(!selectedJob)setError("Seçtiğiniz ilan şu anda yayında değil. Diğer açık pozisyonları inceleyebilirsiniz.");}}).catch((err: Error) => setError(err.message));
  }, [router,requestedJob]);

  useEffect(() => {
    if (!email.includes("@")) return;
    api.examsFor(email).then(setExams).catch(() => setExams([]));
  }, [email]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!selected || (cvSource==="upload"?!file:!libraryCV)) return;
    setBusy("apply");
    setError("");
    const form = new FormData();
    form.set("job_id", String(selected.id));
    form.set("job_version",String(selected.version));
    form.set("full_name", name);
    form.set("email", email);
    if(cvSource==="upload"&&file)form.set("cv",file);
    else form.set("cv_id",libraryCV);
    try {
      setResult(await api.apply(form));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Başvuru gönderilemedi");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="candidate-positions">
      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_0.9fr]">
        <section>
          <p className="text-sm text-muted">AÇIK POZİSYONLAR</p>
          <button type="button" className="mt-3 text-xs text-pine underline" onClick={()=>{api.jobs().then(rows=>{setJobs(rows);setSelected(null);setResult(null);setError("");}).catch((e:Error)=>setError(e.message));}}>İlan listesini yenile</button>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">Bir sonraki adımınız için rol seçin.</h1>
          <div className="positions-saved-intro"><Link href="/aday/kaydedilenler">Kaydettiğim ilanlar ↗</Link><p>İlanları daha sonra incelemek için kaydedebilirsiniz.</p></div>
          {saved.error&&<div className="position-save-error" role="alert"><p>{saved.error}</p><button type="button" onClick={saved.reload}>Kayıt durumunu yenile</button></div>}
          <p role="status" className="review-success">{saved.notice}</p>
          {exams.length > 0 && (
            <div className="mt-4 rounded-2xl border border-line bg-card p-4 text-sm">
              <p className="text-muted">Bu e-postaya tanımlı sınav</p>
              {exams.map((exam) => (
                <Link key={exam.id} href={`/sinav/${exam.id}`} className="mt-2 block underline">
                  {exam.job_title} · {exam.status === "submitted" ? `puan ${exam.score}` : exam.status==="cancelled"?"iptal edildi":"çöz"}
                </Link>
              ))}
            </div>
          )}
          {error && !selected && <p className="mt-4 text-sm text-coral">{error}</p>}
          {jobs.length === 0 && !error && <p className="mt-6 border border-line bg-card p-5 text-sm text-muted">Şu anda açık pozisyon bulunmuyor. Yeni ilanlar yayımlandığında burada listelenecek.</p>}
          <div className="mt-6 grid gap-3">
            {jobs.map((job) => (
              <article key={job.id} className="position-card" aria-label={job.title} data-selected={selected?.id===job.id}>
              <button
                type="button"
                onClick={() => {
                  setSelected(job);
                  setResult(null);setError("");
                }}
                className="position-card-open"
              >
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="text-xl">{job.title}</h2>
                  <span className="text-sm text-muted">{job.level}</span>
                </div>
                <p className="mt-1 text-sm text-muted">
                  {job.department} · {job.location}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {job.skills.map((skill) => (
                    <span key={skill} className="rounded-full bg-sand px-2.5 py-1 text-xs">
                      {skill}
                    </span>
                  ))}
                </div>
              </button>
              <div className="position-card-footer"><button type="button" aria-pressed={saved.ids?.has(job.id)||false} disabled={saved.loading||!saved.ids||saved.pendingJob!==null} onClick={()=>void saved.toggle(job.id)}>{saved.pendingJob===job.id?"Kaydediliyor…":saved.ids?.has(job.id)?"Kaydı kaldır":"İlanı kaydet"}</button>{saved.ids?.has(job.id)&&<span>Takip listenizde</span>}</div>
              </article>
            ))}
          </div>
        </section>

        <section className="lg:sticky lg:top-6 lg:self-start">
          {!selected && (
            <div className="rounded-[28px] border border-dashed border-line bg-card p-8 text-muted">
              İncelemek istediğiniz pozisyonu seçin. Özgeçmiş analizi ve mesleki değerlendirme seçenekleri burada açılacak.
            </div>
          )}
          {selected && !result && (
            <form onSubmit={submit} className="rounded-[28px] border border-line bg-card p-6">
              <h2 className="font-display text-3xl">{selected.title}</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted">{selected.description}</p>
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
                className="mt-5 w-full rounded-full bg-ink py-3 text-paper disabled:opacity-60"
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
              {error && <p className="mt-4 text-sm text-coral">{error}</p>}
              <button
                type="submit"
                disabled={busy !== ""}
                className="mt-6 w-full rounded-full bg-pine py-3 text-white hover:bg-pine-dark disabled:opacity-60"
              >
                {busy === "apply" ? "CV okunuyor…" : "Analiz et ve başvur"}
              </button>
            </form>
          )}
          {result && (
            <div className="rounded-[28px] border border-line bg-card p-6">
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
      </div>
    </div>
  );
}
