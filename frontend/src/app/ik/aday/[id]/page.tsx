"use client";
import "@/components/business-features.css";

import Link from "next/link";
import {useRecruiterReturnPath} from "@/components/useRecruiterReturnPath";
import {WorkflowSteps} from "@/components/WorkflowSteps";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { NotificationAnchor } from "@/components/NotificationAnchor";
import { ApplicationWithdrawal } from "@/components/ApplicationWithdrawal";
import { ApplicationPortfolio } from "@/components/CandidatePortfolio";
import { ApplicationMessages } from "@/components/ApplicationMessages";
import { ApplicationInterviews } from "@/components/Interviews";
import { StageChangeDialog } from "@/components/StageChangeDialog";
import { ProcessTimeline } from "@/components/ProcessTimeline";
import { RecruiterReviews } from "@/components/RecruiterReviews";
import { JobBasisNotice } from "@/components/JobBasisNotice";
import { AnalysisExplanation } from "@/components/AnalysisExplanation";
import { ScoreRing } from "@/components/ScoreRing";
import { api, readSession } from "@/lib/api";
import { STAGES, type Application } from "@/lib/types";

const sectionLabels: Record<string, string> = {
  genel: "Genel",
  deneyim: "Deneyim",
  egitim: "Eğitim",
  projeler: "Projeler",
  yetenekler: "Yetenekler",
};

export default function CandidateDetailPage() {
  const params = useParams<{ id: string }>();
  const returnTo=useRecruiterReturnPath();
  const [retry,setRetry]=useState(0);
  const [panel,setPanel]=useState<"overview"|"decision"|"communication">("overview");
  useEffect(()=>{function section(){const hash=window.location.hash;setPanel(hash==="#mulakatlar"||hash==="#basvuru-durumu"||hash==="#degerlendirme"?"decision":hash==="#mesajlar"||hash==="#geri-cekme"?"communication":"overview");}section();window.addEventListener("hashchange",section);return()=>window.removeEventListener("hashchange",section);},[]);
  function selectPanel(value:"overview"|"decision"|"communication"){
    setPanel(value);
    window.history.replaceState(window.history.state,"",window.location.pathname+window.location.search+(value==="decision"?"#basvuru-durumu":value==="communication"?"#mesajlar":""));
  }
  const [moveStage,setMoveStage]=useState<string|null>(null);
  const [historyRevision,setHistoryRevision]=useState(0);
  const [item, setItem] = useState<Application | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let active=true;
    api.application("", Number(params.id)).then(value=>{if(active){setItem(value);setError("");}}).catch((err: Error) => {if(active)setError(err.message);});
    return()=>{active=false;};
  }, [params.id,retry]);

  async function createExam() {
    const session = readSession();
    if (!session || !item) return;
    setPending(true);
    try {
      await api.createExam(session.token, item.id);
      setItem(await api.application(session.token,item.id));
      setHistoryRevision(value=>value+1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sınav üretilemedi");
    } finally {
      setPending(false);
    }
  }

  if (error&&!item) return <div role="alert" className="candidate-message"><p>{error}</p><button type="button" className="review-more" onClick={()=>{setError("");setRetry(v=>v+1);}}>Yeniden dene</button><Link href={returnTo} className="flow-back">Panele dön</Link></div>;
  if (!item) return <p className="text-sm text-muted">Aday yükleniyor…</p>;

  return (
    <div>
      {error&&<p role="alert" className="review-error">{error}</p>}
      <WorkflowSteps steps={[{label:"İlanı seç",href:`/ik?job_id=${item.job_id}`},{label:"Adayı incele"},{label:"Karar ver / görüşme planla"}]} current={panel==="decision"?3:2}/>
      <NotificationAnchor/>
      {moveStage&&<StageChangeDialog candidate={item} stage={moveStage} onSaved={updated=>{setItem(updated);setMoveStage(null);setHistoryRevision(value=>value+1);}} onCancel={()=>setMoveStage(null)} />}
      <Link href={returnTo} className="flow-back">
        Panele dön
      </Link>
      <div id="basvuru-durumu" className="mt-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm text-muted">{item.job_title}</p>
          <h1 className="text-2xl font-semibold tracking-tight">{item.full_name}</h1>
          <p className="mt-1 text-sm text-muted">{item.email}</p>
        </div>
        <div><p className="text-sm text-muted">Güncel aşama: {STAGES.find(stage=>stage.id===item.stage)?.label}</p>{panel!=="decision"?<button type="button" className="flow-primary" onClick={()=>selectPanel("decision")}>Karar ve görüşmeye geç ↗</button>:<p className="text-sm text-muted">Kararınızı kaydedin veya görüşme planlayın.</p>}</div>
      </div>

      <nav className="flow-section-tabs" aria-label="Başvuru bölümleri">{([["overview","Aday özeti"],["decision","Karar ve görüşme"],["communication","Mesajlar ve geçmiş"]] as const).map(([id,label])=><button type="button" key={id} aria-pressed={panel===id} aria-controls={`hr-${id}`} onClick={()=>selectPanel(id)}>{label}</button>)}</nav>
<section id="hr-overview" className="flow-section-content" hidden={panel!=="overview"} aria-label="Aday özeti">      <div className="mt-6 grid gap-4 lg:grid-cols-[220px_1fr]">
        <article className="flex flex-col items-center rounded-[5px] border border-line bg-card p-5">
          <ScoreRing score={item.score} size={120} />
          <p className="mt-3 text-sm text-muted">Kayıtlı CV uyumu</p>
          {item.exam_score !== null && (
            <p className="mt-2 text-center text-sm text-muted">
              Sınav {Math.round(item.exam_score)} · birleşik {item.composite_score}
            </p>
          )}
          <dl className="mt-4 grid w-full grid-cols-2 gap-2 text-center text-sm">
            <div className="rounded-2xl bg-paper p-2">
              <dt className="text-muted">Yetkinlik</dt>
              <dd className="font-display text-2xl">{item.skill_score}</dd>
            </div>
            <div className="rounded-2xl bg-paper p-2">
              <dt className="text-muted">Metin benzerliği</dt>
              <dd className="font-display text-2xl">{item.semantic_score}</dd>
            </div>
          </dl>
        </article>
        <article className="rounded-[5px] border border-line bg-card p-5">
          <h2 className="text-lg">Değerlendirme</h2>
          <p className="mt-2 text-sm leading-relaxed">{item.summary}</p>
          <h3 className="mt-5 text-sm text-muted">Bulunan yetkinlikler</h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {item.matched_skills.length === 0 && <span className="text-sm">Yok</span>}
            {item.matched_skills.map((skill) => (
              <span key={skill} className="rounded-full bg-sand px-3 py-1 text-sm">
                {skill}
              </span>
            ))}
          </div>
          <h3 className="mt-4 text-sm text-muted">CV’de kanıt bulunamayan gereksinimler</h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {item.missing_skills.length === 0 && <span className="text-sm">Tüm gereksinimler için metinsel eşleşme var</span>}
            {item.missing_skills.map((skill) => (
              <span key={skill} className="rounded-full border border-dashed border-coral px-3 py-1 text-sm text-coral">
                {skill}
              </span>
            ))}
          </div>
          {item.extra_skills.length > 0 && (
            <>
              <h3 className="mt-4 text-sm text-muted">CV’de olup ilanda aranmayanlar</h3>
              <div className="mt-2 flex flex-wrap gap-2">
                {item.extra_skills.map((skill) => (
                  <span key={skill} className="rounded-full border border-line px-3 py-1 text-sm">
                    {skill}
                  </span>
                ))}
              </div>
            </>
          )}
        </article>
      </div>

      {item.cover_letter&&<section className="business-card business-detail-section" aria-label="Adayın ön yazısı"><h3>Adayın ön yazısı</h3><p>{item.cover_letter}</p></section>}
      {item.job_basis&&<JobBasisNotice basis={item.job_basis}/>}
      <ApplicationPortfolio key={`portfolio-${item.id}`} applicationId={item.id}/>

<details className="flow-secondary"><summary>Analiz dayanakları, yetkinlik açığı ve CV metni</summary>
      {item.explanation && <AnalysisExplanation report={item.explanation} />}

      <article id="yetkinlik-acigi" className="mt-4 rounded-[5px] border border-line bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg">Yetkinlik açığı</h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed">{item.gap.narrative}</p>
          </div>

        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div>
            <h3 className="text-sm text-muted">CV’de kanıt bulunamayan teknik gereksinimler</h3>
            <ul className="mt-2 grid gap-2">
              {item.gap.technical_missing.length === 0 && <li className="text-sm">Tüm gereksinimler için metinsel eşleşme var</li>}
              {item.gap.technical_missing.map((gap) => (
                <li key={gap.skill} className="rounded-2xl bg-paper px-3 py-2 text-sm">
                  <span className="font-medium text-coral">{gap.skill}</span>
                  <span className="mt-1 block text-muted">{gap.tip}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="text-sm text-muted">CV’de kanıt bulunamayan sosyal beklentiler</h3>
            <ul className="mt-2 grid gap-2">
              {item.gap.social_missing.length === 0 && <li className="text-sm">Tüm gereksinimler için metinsel eşleşme var</li>}
              {item.gap.social_missing.map((gap) => (
                <li key={gap.skill} className="rounded-2xl bg-paper px-3 py-2 text-sm">
                  <span className="font-medium text-coral">{gap.skill}</span>
                  <span className="mt-1 block text-muted">{gap.tip}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </article>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {Object.entries(item.sections).map(([key, value]) => (
          <article key={key} className="rounded-3xl border border-line bg-card p-5">
            <h2 className="text-sm font-medium text-muted">{sectionLabels[key] ?? key}</h2>
            <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed">{value}</p>
          </article>
        ))}
      </div>

      <article className="mt-4 rounded-3xl border border-line bg-card p-5">
        <h2 className="text-sm font-medium text-muted">Çıkarılan metin · {item.cv_filename}</h2>
        <pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap font-sans text-sm leading-relaxed">
          {item.cv_text}
        </pre>
      </article>
</details>
</section>
<section id="hr-decision" className="flow-section-content" hidden={panel!=="decision"} aria-label="Karar ve görüşme">        <label className="text-sm">
          Aşama
          <select
            value={item.stage}
            disabled={item.stage==="geri_cekildi"}
            onChange={event=>{if(event.target.value!==item.stage)setMoveStage(event.target.value);}}
            className="mt-2 block rounded-2xl border border-line bg-card px-3 py-2"
          >
            {STAGES.map((stage) => (
              <option key={stage.id} value={stage.id} disabled={stage.id==="geri_cekildi"}>
                {stage.label}
              </option>
            ))}
          </select>
        </label>
      <ApplicationInterviews key={`interviews-${item.id}`} applicationId={item.id} manage readOnly={item.stage==="geri_cekildi"}/>
      <RecruiterReviews key={item.id} applicationId={item.id} onSaved={()=>setHistoryRevision(value=>value+1)} /><details id="degerlendirme" className="flow-secondary"><summary>Mesleki değerlendirme ve sınav</summary>          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => createExam().catch((err: Error) => setError(err.message))}
              disabled={pending || Boolean(item.exam_id)||item.stage==="geri_cekildi"}
              className="rounded-full bg-pine px-4 py-2 text-sm text-white disabled:opacity-60"
            >
              {item.exam_id ? "Başvuru sınavı hazır" : pending ? "Üretiliyor…" : "Başvuruya sınav bağla"}
            </button>
            {item.exam_id && (
              <Link href={`/sinav/${item.exam_id}`} className="text-center text-sm underline">
                Sınavı aç
              </Link>
            )}
          </div></details></section>
<section id="hr-communication" className="flow-section-content" hidden={panel!=="communication"} aria-label="Mesajlar ve geçmiş">      <ApplicationWithdrawal key={`withdrawal-${item.id}`} applicationId={item.id} stage={item.stage} onRefresh={async()=>{setItem(await api.application("",item.id));setHistoryRevision(value=>value+1);}}/>
      <ApplicationMessages key={`messages-${item.id}`} applicationId={item.id} role="recruiter"/>
      <ProcessTimeline key={`timeline-${item.id}`} applicationId={item.id} revision={historyRevision} /></section>
    </div>
  );
}
