"use client";

import { FormEvent, useEffect, useState } from "react";
import { api, readSession } from "@/lib/api";
import type { Job } from "@/lib/types";

const empty = {
  title: "",
  department: "Mühendislik",
  level: "Junior",
  location: "İstanbul / Hibrit",
  description: "",
  skillsText: "Python, Git, SQL",
};

export default function JobsPage() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [form, setForm] = useState(empty);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    api.jobs().then(setJobs).catch((err: Error) => setError(err.message));
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const session = readSession();
    if (!session) return;
    setPending(true);
    setError("");
    try {
      const created = await api.createJob(session.token, {
        title: form.title,
        department: form.department,
        level: form.level,
        location: form.location,
        description: form.description,
        skills: form.skillsText.split(",").map((item) => item.trim()).filter(Boolean),
      });
      setJobs((current) => [...current, created]);
      setForm(empty);
    } catch (err) {
      setError(err instanceof Error ? err.message : "İlan kaydedilemedi");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="grid gap-8 xl:grid-cols-[1fr_360px]">
      <section>
        <h1 className="text-2xl font-semibold tracking-tight">İlanlar</h1>
        <div className="mt-6 grid gap-3">
          {jobs.map((job) => (
            <article key={job.id} className="rounded-3xl border border-line bg-card p-5">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-xl">{job.title}</h2>
                <span className="text-sm text-muted">
                  {job.level} · {job.application_count ?? 0} başvuru
                </span>
              </div>
              <p className="mt-1 text-sm text-muted">
                {job.department} · {job.location}
              </p>
              <p className="mt-3 text-sm leading-relaxed">{job.description}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {job.skills.map((skill) => (
                  <span key={skill} className="rounded-full bg-sand px-2.5 py-1 text-xs">
                    {skill}
                  </span>
                ))}
              </div>
            </article>
          ))}
        </div>
      </section>

      <form onSubmit={submit} className="h-fit rounded-[28px] border border-line bg-card p-5">
        <h2 className="font-display text-2xl">Yeni ilan</h2>
        <label className="mt-4 block text-sm" htmlFor="title">
          Başlık
        </label>
        <input
          id="title"
          value={form.title}
          onChange={(event) => setForm({ ...form, title: event.target.value })}
          className="mt-2 w-full rounded-2xl border border-line bg-paper px-3 py-2 outline-none focus:border-pine"
          required
        />
        <div className="mt-3 grid grid-cols-2 gap-3">
          <label className="text-sm">
            Departman
            <input
              value={form.department}
              onChange={(event) => setForm({ ...form, department: event.target.value })}
              className="mt-2 w-full rounded-2xl border border-line bg-paper px-3 py-2 outline-none focus:border-pine"
            />
          </label>
          <label className="text-sm">
            Seviye
            <select
              value={form.level}
              onChange={(event) => setForm({ ...form, level: event.target.value })}
              className="mt-2 w-full rounded-2xl border border-line bg-paper px-3 py-2"
            >
              <option>Junior</option>
              <option>Mid</option>
              <option>Senior</option>
            </select>
          </label>
        </div>
        <label className="mt-3 block text-sm" htmlFor="location">
          Konum
        </label>
        <input
          id="location"
          value={form.location}
          onChange={(event) => setForm({ ...form, location: event.target.value })}
          className="mt-2 w-full rounded-2xl border border-line bg-paper px-3 py-2 outline-none focus:border-pine"
        />
        <label className="mt-3 block text-sm" htmlFor="description">
          İlan metni
        </label>
        <textarea
          id="description"
          value={form.description}
          onChange={(event) => setForm({ ...form, description: event.target.value })}
          className="mt-2 min-h-28 w-full rounded-2xl border border-line bg-paper px-3 py-2 outline-none focus:border-pine"
          required
        />
        <label className="mt-3 block text-sm" htmlFor="skills">
          Yetkinlikler (virgülle)
        </label>
        <input
          id="skills"
          value={form.skillsText}
          onChange={(event) => setForm({ ...form, skillsText: event.target.value })}
          className="mt-2 w-full rounded-2xl border border-line bg-paper px-3 py-2 outline-none focus:border-pine"
          required
        />
        {error && <p className="mt-3 text-sm text-coral">{error}</p>}
        <button
          type="submit"
          disabled={pending}
          className="mt-5 w-full rounded-full bg-pine py-3 text-white hover:bg-pine-dark disabled:opacity-60"
        >
          {pending ? "Kaydediliyor…" : "İlanı yayınla"}
        </button>
      </form>
    </div>
  );
}
