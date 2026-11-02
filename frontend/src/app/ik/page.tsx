"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { scoreTone } from "@/components/ScoreRing";
import { api, readSession } from "@/lib/api";
import { STAGES, type Application, type Stats } from "@/lib/types";

export default function BoardPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [rows, setRows] = useState<Application[]>([]);
  const [error, setError] = useState("");

  async function load() {
    const session = readSession();
    if (!session) return;
    const [nextStats, nextRows] = await Promise.all([api.stats(session.token), api.applications(session.token)]);
    setStats(nextStats);
    setRows(nextRows);
  }

  useEffect(() => {
    load().catch((err: Error) => setError(err.message));
  }, []);

  async function move(id: number, stage: string) {
    const session = readSession();
    if (!session) return;
    const updated = await api.setStage(session.token, id, stage);
    setRows((current) => current.map((item) => (item.id === id ? updated : item)));
    const nextStats = await api.stats(session.token);
    setStats(nextStats);
  }

  const metrics = [
    { label: "Açık ilan", value: stats?.jobs ?? "—" },
    { label: "Toplam başvuru", value: stats?.applications ?? "—" },
    { label: "Ortalama uyum", value: stats?.average_score ?? "—" },
    { label: "İlerleyen aday", value: stats?.advanced ?? "—" },
  ];

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">Aday panosu</h1>
      <p className="mt-2 max-w-2xl text-sm text-muted">
        Kartı sürükleyin veya aşamayı listeden değiştirin. Sınav, aday sayfasından üretilir. Görüntülü mülakat
        ikinci döneme kaldı.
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

      <div className="mt-6 flex gap-3 overflow-x-auto pb-4">
        {STAGES.map((stage) => (
          <section
            key={stage.id}
            className="w-64 shrink-0 rounded-3xl bg-sand/70 p-3"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              const id = Number(event.dataTransfer.getData("text/plain"));
              if (id) move(id, stage.id).catch((err: Error) => setError(err.message));
            }}
          >
            <header className="flex items-center justify-between px-1 py-1">
              <h2 className="text-sm">{stage.label}</h2>
              <span className="text-xs text-muted">{rows.filter((row) => row.stage === stage.id).length}</span>
            </header>
            <div className="mt-2 grid gap-2">
              {rows
                .filter((row) => row.stage === stage.id)
                .map((row) => (
                  <article
                    key={row.id}
                    draggable
                    onDragStart={(event) => event.dataTransfer.setData("text/plain", String(row.id))}
                    className="cursor-grab rounded-2xl border border-line bg-card p-3 active:cursor-grabbing"
                  >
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
                      onChange={(event) => move(row.id, event.target.value).catch((err: Error) => setError(err.message))}
                      className="mt-1 w-full rounded-xl border border-line bg-paper px-2 py-1 text-xs"
                    >
                      {STAGES.map((item) => (
                        <option key={item.id} value={item.id}>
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
