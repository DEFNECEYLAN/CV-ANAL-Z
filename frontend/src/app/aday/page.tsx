"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { ScoreRing } from "@/components/ScoreRing";
import { API, api } from "@/lib/api";
import type { Application, ExamLink, Job } from "@/lib/types";

export default function CandidatePage() {
  const router = useRouter();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [selected, setSelected] = useState<Job | null>(null);
  const [name, setName] = useState("Elif Kara");
  const [email, setEmail] = useState("elif.kara@ornek.com");
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<Application | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"" | "exam" | "apply">("");
  const [exams, setExams] = useState<ExamLink[]>([]);

  useEffect(() => {
    api.jobs().then(setJobs).catch((err: Error) => setError(err.message));
  }, []);

  useEffect(() => {
    if (!email.includes("@")) return;
    api.examsFor(email).then(setExams).catch(() => setExams([]));
  }, [email]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!selected || !file) return;
    setBusy("apply");
    setError("");
    const form = new FormData();
    form.set("job_id", String(selected.id));
    form.set("full_name", name);
    form.set("email", email);
    form.set("cv", file);
    try {
      setResult(await api.apply(form));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Başvuru gönderilemedi");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="mx-auto min-h-screen max-w-6xl px-6 py-6">
      <header className="flex items-center justify-between">
        <Link href="/" className="text-sm font-semibold tracking-tight">
          CvDoJo
        </Link>
        <Link href="/giris" className="text-sm text-muted">
          İK girişi
        </Link>
      </header>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_0.9fr]">
        <section>
          <p className="text-sm text-muted">Meslekler</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">Kendini test etmek istediğin rolü seç.</h1>
          <p className="mt-3 text-sm text-muted">
            Deneme dosyası:{" "}
            <a className="underline" href={`${API}/samples/ornek-cv.pdf`}>
              örnek CV
            </a>
          </p>
          {exams.length > 0 && (
            <div className="mt-4 rounded-2xl border border-line bg-card p-4 text-sm">
              <p className="text-muted">Bu e-postaya tanımlı sınav</p>
              {exams.map((exam) => (
                <Link key={exam.id} href={`/sinav/${exam.id}`} className="mt-2 block underline">
                  {exam.job_title} · {exam.status === "submitted" ? `puan ${exam.score}` : "çöz"}
                </Link>
              ))}
            </div>
          )}
          {error && !selected && <p className="mt-4 text-sm text-coral">{error}</p>}
          <div className="mt-6 grid gap-3">
            {jobs.map((job) => (
              <button
                key={job.id}
                type="button"
                onClick={() => {
                  setSelected(job);
                  setResult(null);
                }}
                className={`rounded-3xl border p-5 text-left ${
                  selected?.id === job.id ? "border-pine bg-card" : "border-line bg-card/70"
                }`}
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
            ))}
          </div>
        </section>

        <section className="lg:sticky lg:top-6 lg:self-start">
          {!selected && (
            <div className="rounded-[28px] border border-dashed border-line bg-card p-8 text-muted">
              Soldan bir meslek seç. Sınav o rolün seviyesine ve yetkinliklerine göre açılır.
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
                {busy === "exam" ? "Sınav hazırlanıyor…" : "Bu meslekte kendini test et"}
              </button>
              <p className="mt-6 text-sm text-muted">İstersen aynı role CV’nle de başvurabilirsin.</p>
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
              <button
                type="button"
                onClick={() => setResult(null)}
                className="mt-6 text-sm underline"
              >
                Başka bir CV dene
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
