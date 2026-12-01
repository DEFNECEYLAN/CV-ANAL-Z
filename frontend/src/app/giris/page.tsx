"use client";

import Link from "next/link";
import {useRouter} from "next/navigation";
import {FormEvent, useState} from "react";
import {api, writeSession} from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [register, setRegister] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault(); setPending(true); setError("");
    try {
      const session = register ? await api.register(name,email,password) : await api.login(email,password);
      writeSession(session);
      router.push(session.role === "recruiter" ? "/ik" : "/aday/ozet");
    } catch (err) {setError(err instanceof Error ? err.message : "İşlem tamamlanamadı.");}
    finally {setPending(false);}
  }
  return <main id="main-content" className="auth-layout">
    <section className="auth-story"><Link href="/" className="wordmark">CvDoJo <span className="brand-caption">YETKİNLİK PLATFORMU</span></Link><div><p className="eyebrow">BİR SONRAKİ ADIMINIZ</p><h1>Deneyimden<br /><em>yetkinliğe.</em></h1><p>Başvurularınızı ve mesleki hazırlığınızı tek bir çalışma alanından yönetin.</p></div><Link href="/" className="text-action">← Ana sayfaya dönün</Link></section>
    <section className="auth-form-area"><form onSubmit={submit} className="auth-form"><p className="eyebrow">ÇALIŞMA ALANINIZ</p><h2>{register ? "Hesabınızı oluşturun" : "Tekrar hoş geldiniz"}</h2><p className="text-muted mt-3 mb-8 text-sm">{register ? "CV analizi ve mesleki değerlendirmeler için aday hesabınızı oluşturun." : "Devam etmek için hesap bilgilerinizle giriş yapın."}</p>
      {register && <><label htmlFor="name">Ad soyad</label><input id="name" autoComplete="name" value={name} onChange={e=>setName(e.target.value)} minLength={3} maxLength={120} required /></>}
      <label htmlFor="email">E-posta adresi</label><input id="email" type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} maxLength={180} required />
      <label htmlFor="password">Şifre</label><input id="password" type="password" autoComplete={register ? "new-password" : "current-password"} value={password} onChange={e=>setPassword(e.target.value)} minLength={register ? 12 : 1} maxLength={128} required />
      {register && <p className="mt-2 text-xs text-muted">En az 12 karakter kullanın. Başka hesaplarınızda kullandığınız bir şifreyi seçmeyin.</p>}
      {error && <p role="alert" className="mt-4 text-sm text-coral">{error}</p>}
      <button disabled={pending} className="portal-button mt-6 w-full" type="submit">{pending ? "İşlem yapılıyor…" : register ? "Aday hesabı oluştur" : "Giriş yap"}<span aria-hidden>↗</span></button>
      {!register&&<Link href="/sifremi-unuttum" className="mt-4 block text-sm text-pine underline underline-offset-4">Şifremi unuttum</Link>}
      <button className="mt-6 text-sm text-pine underline underline-offset-4" type="button" onClick={()=>{setRegister(!register);setError("");setPassword("");}}>{register ? "Hesabınız var mı? Giriş yapın" : "Aday hesabı oluşturun"}</button>
      <p className="auth-notice">İK hesapları kurum yöneticisi tarafından tanımlanır.</p>
    </form></section>
  </main>;
}
