"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { api,ApiError } from "@/lib/api";
import type { ExamPaper, ExamQuestion } from "@/lib/types";

const labels: Record<string, string> = {
  mcq: "Çoktan seçmeli",
  scenario: "Senaryo",
  open: "Açık uçlu",
  code: "Kod",
};

function remainingLabel(deadline: string | null) {
  if (!deadline) return "08:00";
  const left = Math.max(0, Math.floor((new Date(deadline).getTime() - Date.now()) / 1000));
  const minutes = String(Math.floor(left / 60)).padStart(2, "0");
  const seconds = String(left % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

function submittedAnswer(question:ExamQuestion){
  if(question.kind!=="mcq")return question.body;
  const index=question.body&&/^\d+$/.test(question.body)?Number(question.body):-1;
  return question.options[index]??"Seçenek bilgisi bulunamadı.";
}

export default function ExamPage() {
  const params = useParams<{ id: string }>();
  const examId = Number(params.id);
  const [paper, setPaper] = useState<ExamPaper | null>(null);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [error, setError] = useState("");
  const [clock, setClock] = useState("08:00");
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    api.exam(examId).then((next) => {
      setPaper(next);
      const seeded: Record<number, string> = {};
      next.questions.forEach((question) => {
        seeded[question.id] = question.body || question.starter || "";
      });
      setAnswers(seeded);
    }).catch((err: Error) => setError(err.message));
  }, [examId]);

  useEffect(() => {
    if (!paper || paper.status !== "started") return;
    const timer = window.setInterval(() => setClock(remainingLabel(paper.deadline)), 1000);
    return () => window.clearInterval(timer);
  }, [paper]);

  useEffect(() => {
    if (!paper || paper.status !== "started") return;
    const onHide = () => {
      if (document.visibilityState !== "hidden") return;
      setNotice("Sekme değişimi kayda geçti.");
      api.tabExam(examId).then((result) => {
        setPaper((current) => (current ? { ...current, tab_switches: result.tab_switches } : current));
      }).catch(() => undefined);
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [paper, examId]);

  const done = paper?.status === "submitted";
  const title = useMemo(() => paper?.job_title ?? "Sınav", [paper]);

  async function begin() {
    setPending(true);
    setError("");
    try {
      const next = await api.startExam(examId);
      setPaper(next);
      setClock(remainingLabel(next.deadline));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sınav başlamadı");
      if(err instanceof ApiError&&err.status===409)void api.exam(examId).then(setPaper).catch(()=>undefined);
    } finally {
      setPending(false);
    }
  }

  async function submit() {
    if (!paper) return;
    setPending(true);
    setError("");
    try {
      const next = await api.submitExam(
        examId,
        paper.questions.map((question) => ({ question_id: question.id, body: answers[question.id] ?? "" })),
      );
      setPaper(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Teslim edilemedi");
      if(err instanceof ApiError&&err.status===409)void api.exam(examId).then(setPaper).catch(()=>undefined);
    } finally {
      setPending(false);
    }
  }

  if (error && !paper) return <p className="p-8 text-sm text-coral">{error}</p>;
  if (!paper) return <p className="p-8 text-sm text-muted">Sınav yükleniyor…</p>;

  return (
    <div className="mx-auto min-h-screen max-w-3xl px-6 py-8 [overflow-wrap:anywhere]">
      <Link href={paper.application_id?`/aday/basvurular/${paper.application_id}#degerlendirme`:"/aday/basvurular"} className="text-sm text-muted">
        {paper.application_id?"← Başvuruma dön":"← Başvurularıma dön"}
      </Link>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 max-w-full">
          <p className="text-sm text-muted">
            {paper.candidate} · {title} · {paper.level}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">{done ? "Sınav sonucu" : "Sınav"}</h1>
        </div>
        {paper.status === "started" && <p className="text-2xl font-semibold tabular-nums">{clock}</p>}
        {done && paper.score !== null && <p className="text-3xl font-semibold text-pine">{Math.round(paper.score)}</p>}
      </div>
      {paper.status === "started" && (
        <p className="mt-3 text-sm text-muted">
          Sekme değiştirmek kayda geçer. Şu an {paper.tab_switches} kayıt var. İlk kayıttan sonra her biri puandan düşer.
          {notice && <span className="ml-2 text-coral">{notice}</span>}
        </p>
      )}
      {done && (
        <p className="mt-3 text-sm text-muted">
          Sekme kaydı: {paper.tab_switches}
          {paper.overtime ? " · süre aşıldı" : ""}
        </p>
      )}

      {paper.status==="cancelled"&&<div role="status" className="candidate-message"><h2>Değerlendirme iptal edildi</h2><p>Bu başvuru geri çekildiği için sınav başlatılamaz veya teslim edilemez. Tamamlanmış değerlendirmeler kayıtlı kalır.</p><Link href="/aday/basvurular">Başvurularıma dön ↗</Link></div>}
      {paper.status === "ready" && (
        <div className="mt-8 rounded-[28px] border border-line bg-card p-6">
          <p className="text-sm leading-relaxed">
            {paper.questions.length} soru, {Math.round(paper.duration_seconds / 60)} dakika. Sorular pozisyon
            seviyesine ve gereken yetkinliklere göre hazırlanır. Sonuçlar otomatik değerlendirme ölçütlerine dayanır; nihai işe alım kararı insan kaynakları ekibine aittir.
          </p>
          <button
            type="button"
            onClick={() => begin()}
            disabled={pending}
            className="mt-6 rounded-full bg-pine px-5 py-3 text-sm text-white hover:bg-pine-dark disabled:opacity-60"
          >
            {pending ? "Başlıyor…" : "Sınava başla"}
          </button>
        </div>
      )}

      {(paper.status === "started"||done) && (
        <div className="mt-8 grid gap-4">
          {paper.questions.map((question, index) => (
            <article key={question.id} className="rounded-[28px] border border-line bg-card p-5">
              <p className="text-xs text-muted">
                {index + 1}. {labels[question.kind]} · {question.skill} · {question.points} puan
              </p>
              <h2 className="mt-2 text-lg leading-snug">{question.prompt}</h2>
              {question.kind === "mcq" && !done && (
                <div className="mt-4 grid gap-2">
                  {question.options.map((option, optionIndex) => (
                    <label key={option} className="flex items-center gap-3 rounded-2xl border border-line px-3 py-2 text-sm">
                      <input
                        type="radio"
                        name={`q-${question.id}`}
                        checked={answers[question.id] === String(optionIndex)}
                        onChange={() => setAnswers({ ...answers, [question.id]: String(optionIndex) })}
                      />
                      {option}
                    </label>
                  ))}
                </div>
              )}
              {question.kind !== "mcq" && !done && (
                <textarea
                  value={answers[question.id] ?? ""}
                  onChange={(event) => setAnswers({ ...answers, [question.id]: event.target.value })}
                  className="mt-4 min-h-32 w-full rounded-2xl border border-line bg-paper px-3 py-2 font-mono text-sm outline-none focus:border-pine"
                />
              )}
              {done && (
                <div className="mt-4 text-sm">
                  {question.body && <pre className="whitespace-pre-wrap rounded-2xl bg-paper p-3 font-sans">{submittedAnswer(question)}</pre>}
                  <p className="mt-2">
                    {question.awarded} puan · {question.feedback}
                  </p>
                  {question.flagged && <p className="mt-1 text-coral">Kopya benzerliği işareti var.</p>}
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {error && <p className="mt-4 text-sm text-coral">{error}</p>}
      {paper.status === "started" && (
        <button
          type="button"
          onClick={() => submit()}
          disabled={pending}
          className="mt-6 rounded-full bg-pine px-5 py-3 text-sm text-white hover:bg-pine-dark disabled:opacity-60"
        >
          {pending ? "Puanlanıyor…" : "Teslim et"}
        </button>
      )}
    </div>
  );
}
