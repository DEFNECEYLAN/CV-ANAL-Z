"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { api, writeSession } from "@/lib/api";

const demos = [
  { role: "İK uzmanı", email: "ik@irmap.local", password: "demo123", hint: "Pano, ilan ve aday skorları" },
  { role: "Aday", email: "aday@irmap.local", password: "demo123", hint: "Açık ilanlar ve CV yükleme" },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("ik@irmap.local");
  const [password, setPassword] = useState("demo123");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      const session = await api.login(email, password);
      writeSession(session);
      router.push(session.role === "recruiter" ? "/ik" : "/aday");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Giriş yapılamadı");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mx-auto grid min-h-screen max-w-6xl items-center gap-10 px-6 py-10 lg:grid-cols-2">
      <div>
        <Link href="/" className="text-sm font-semibold tracking-tight">
          CvDoJo
        </Link>
        <h1 className="mt-8 text-3xl font-semibold tracking-tight">Panele girin</h1>
        <p className="mt-4 max-w-md text-muted">
          İK hesabı adayları huni üzerinde taşır. Aday hesabı açık ilanlara özgeçmiş bırakır.
        </p>
        <div className="mt-8 grid gap-3">
          {demos.map((demo) => (
            <button
              key={demo.email}
              type="button"
              onClick={() => {
                setEmail(demo.email);
                setPassword(demo.password);
              }}
              className="rounded-2xl border border-line bg-card px-4 py-3 text-left hover:border-pine"
            >
              <span className="block text-sm text-muted">{demo.role}</span>
              <span className="mt-1 block">{demo.email}</span>
              <span className="mt-1 block text-sm text-muted">{demo.hint} · şifre demo123</span>
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={submit} className="rounded-[28px] border border-line bg-card p-6">
        <label className="block text-sm" htmlFor="email">
          E-posta
        </label>
        <input
          id="email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="mt-2 w-full rounded-2xl border border-line bg-paper px-4 py-3 outline-none focus:border-pine"
          required
        />
        <label className="mt-4 block text-sm" htmlFor="password">
          Şifre
        </label>
        <input
          id="password"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="mt-2 w-full rounded-2xl border border-line bg-paper px-4 py-3 outline-none focus:border-pine"
          required
        />
        {error && <p className="mt-4 text-sm text-coral">{error}</p>}
        <button
          type="submit"
          disabled={pending}
          className="mt-6 w-full rounded-full bg-pine py-3 text-white hover:bg-pine-dark disabled:opacity-60"
        >
          {pending ? "Giriliyor…" : "Giriş yap"}
        </button>
      </form>
    </div>
  );
}
