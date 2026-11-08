"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { StageChangeDialog } from "@/components/StageChangeDialog";
import { scoreTone } from "@/components/ScoreRing";
import { api } from "@/lib/api";
import { STAGES, type Application, type Stats } from "@/lib/types";

export default function BoardPage() {
  const [moveTarget,setMoveTarget]=useState<{candidate:Application;stage:string}|null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [rows, setRows] = useState<Application[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [jobFilter, setJobFilter] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([api.stats(""), api.applications("")]).then(([nextStats, nextRows]) => {
      if (active) {setStats(nextStats); setRows(nextRows);}
    }).catch((err: Error) => {if (active) setError(err.message);});
    return () => {active = false;};
  }, []);

  function move(id:number,stage:string) {
    const candidate=rows.find(row=>row.id===id);
    if(candidate&&candidate.stage!==stage&&candidate.stage!=="geri_cekildi"&&stage!=="geri_cekildi")setMoveTarget({candidate,stage});
  }
  function moved(updated:Application) {
    setRows(current=>current.map(row=>row.id===updated.id?updated:row));setMoveTarget(null);
    api.stats("").then(setStats).catch((error:Error)=>setError(error.message));
  }

  const selected = selectedIds.map(id => rows.find(row => row.id === id)).filter((row): row is Application => Boolean(row));
  const selectedJob = selected[0]?.job_id;
  const visibleRows = rows.filter(row => !jobFilter || row.job_id === Number(jobFilter));
  const jobs = [...new Map(rows.map(row => [row.job_id, row.job_title])).entries()];

  function comparisonDisabled(row: Application) {
    return !selectedIds.includes(row.id) && (selectedIds.length >= 3 || (selectedJob !== undefined && selectedJob !== row.job_id) || selected.some(candidate => candidate.email.toLowerCase() === row.email.toLowerCase()));
  }

  function toggleComparison(row: Application) {
    if (comparisonDisabled(row)) return;
    setSelectedIds(current => current.includes(row.id) ? current.filter(id => id !== row.id)
      : current.length < 3 && (!current.length || rows.find(item => item.id === current[0])?.job_id === row.job_id)
        ? [...current, row.id] : current);
  }

  const metrics = [
    { label: "Açık ilan", value: stats?.jobs ?? "—" },
    { label: "Toplam başvuru", value: stats?.applications ?? "—" },
    { label: "Ortalama uyum", value: stats?.average_score ?? "—" },
    { label: "İlerleyen aday", value: stats?.advanced ?? "—" },
  ];

  return (
    <div>
      {moveTarget&&<StageChangeDialog key={`${moveTarget.candidate.id}-${moveTarget.stage}`} candidate={moveTarget.candidate} stage={moveTarget.stage} onSaved={moved} onCancel={()=>setMoveTarget(null)} />}
      <h1 className="text-2xl font-semibold tracking-tight">Aday panosu</h1>
      <p className="mt-2 max-w-2xl text-sm text-muted">
        Başvuruları aşamalar arasında taşıyın. Aday detayında CV eşleşmelerini, dayanaklarını ve mesleki değerlendirmeleri inceleyin.
      </p>
      {error && <p className="mt-4 text-sm text-coral">{error}</p>}

      <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => (
          <article key={metric.label} className="rounded-3xl border border-line bg-card px-4 py-4">
            <p className="text-sm text-muted">{metric.label}</p>
            <p className="mt-2 text-2xl font-semibold">{metric.value}</p>
          </article>
        ))}
      </div>

      <section className="comparison-selector" aria-label="Karşılaştırma seçimi">
        <div className="comparison-selector-heading"><div><h2>Adayları karşılaştırın</h2><p>Aynı pozisyondan 2–3 başvuru seçin. Seçim sırası sütun sırasını belirler.</p></div>
          <label>Pozisyon filtresi<select aria-label="Pozisyon filtresi" value={jobFilter} onChange={event => {setJobFilter(event.target.value);setSelectedIds([]);}}><option value="">Tüm pozisyonlar</option>{jobs.map(([id,title]) => <option key={id} value={id}>{title}</option>)}</select></label>
        </div>
        <div className="comparison-selection" aria-live="polite"><p>{selected.length}/3 başvuru seçildi{selected.length > 0 ? ` · ${selected[0].job_title}` : " · Başlamak için aday kartlarındaki kutuları işaretleyin."}</p>
          <div className="comparison-chips">{selected.map(row => <button key={row.id} type="button" onClick={() => toggleComparison(row)} aria-label={`${row.full_name} seçimini kaldır`}>{row.full_name}<span aria-hidden>×</span></button>)}</div>
        </div>
        <div className="comparison-selector-actions">{selected.length >= 2 ? <Link className="portal-button small" href={`/ik/karsilastir?adaylar=${selectedIds.join(",")}`}>Seçilenleri karşılaştır <span aria-hidden>↗</span></Link> : <button type="button" disabled className="portal-button small disabled:opacity-50">Seçilenleri karşılaştır</button>}{selected.length > 0 && <button className="text-sm text-muted underline underline-offset-4" type="button" onClick={() => setSelectedIds([])}>Seçimi temizle</button>}</div>
        {selected.length > 0 && <p className="comparison-selection-hint">Farklı pozisyonlardaki başvurular seçilemez. En fazla 3 farklı adaya ait başvuru karşılaştırabilirsiniz.</p>}
      </section>

      {rows.length > 0 && visibleRows.length === 0 && <p className="mt-6 text-sm text-muted">Bu pozisyon için başvuru bulunamadı.</p>}
      <div className="mt-6 flex gap-3 overflow-x-auto pb-4" role="region" aria-label="Başvuru aşamaları" tabIndex={0}>
        {STAGES.map((stage) => (
          <section
            key={stage.id}
            aria-label={`${stage.label} aşaması`}
            className="w-64 shrink-0 rounded-3xl bg-sand/70 p-3"
            onDragOver={(event) => {if(stage.id!=="geri_cekildi")event.preventDefault();}}
            onDrop={(event) => {
              event.preventDefault();
              const id = Number(event.dataTransfer.getData("text/plain"));
              if (id) move(id, stage.id);
            }}
          >
            <header className="flex items-center justify-between px-1 py-1">
              <h2 className="text-sm">{stage.label}</h2>
              <span className="text-xs text-muted">{visibleRows.filter((row) => row.stage === stage.id).length}</span>
            </header>
            {stage.id==="geri_cekildi"&&<p className="px-1 py-2 text-[10px] leading-relaxed text-muted">Bu aşamaya adayın geri çekme işlemiyle geçilir.</p>}
            <div className="mt-2 grid gap-2">
              {visibleRows
                .filter((row) => row.stage === stage.id)
                .map((row) => (
                  <article
                    key={row.id}
                    draggable={row.stage!=="geri_cekildi"}
                    onDragStart={(event) => event.dataTransfer.setData("text/plain", String(row.id))}
                    className={`rounded-2xl border border-line bg-card p-3 ${row.stage==="geri_cekildi"?"cursor-default":"cursor-grab active:cursor-grabbing"}`}
                  >
                    <label className="comparison-checkbox" draggable={false}><input type="checkbox" checked={selectedIds.includes(row.id)} disabled={comparisonDisabled(row)} onChange={() => toggleComparison(row)} aria-label={`Karşılaştırmaya ekle: ${row.full_name} · başvuru ${row.id}`} /><span>Karşılaştır</span></label>
                    <Link href={`/ik/aday/${row.id}`} className="block">
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-medium">{row.full_name}</p>
                        <p className={`font-display text-xl ${scoreTone(row.score)}`}>{Math.round(row.score)}</p>
                      </div>
                      <p className="mt-1 text-xs text-muted">
                        {row.job_title}
                        {row.exam_score !== null ? ` · sınav ${Math.round(row.exam_score)}` : ""}
                      </p>
                    </Link>
                    <label className="mt-3 block text-[11px] text-muted" htmlFor={`stage-${row.id}`}>
                      Aşama
                    </label>
                    <select
                      id={`stage-${row.id}`}
                      value={row.stage}
                      disabled={row.stage==="geri_cekildi"}
                      onChange={(event) => move(row.id, event.target.value)}
                      className="mt-1 w-full rounded-xl border border-line bg-paper px-2 py-1 text-xs"
                    >
                      {STAGES.map((item) => (
                        <option key={item.id} value={item.id} disabled={item.id==="geri_cekildi"}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </article>
                ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
