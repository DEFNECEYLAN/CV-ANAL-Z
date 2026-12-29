"use client";

import {Brand} from "@/components/Brand";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {FormEvent, useEffect, useRef, useState} from "react";
import {api, writeSession} from "@/lib/api";
import "./auth.css";
import {PasswordRules} from "@/components/PasswordRules";
import {personName} from "@/lib/person-name";
import {passwordIssue} from "@/lib/password-policy";

type Field = "name" | "email" | "password";

export default function LoginPage() {
  const router = useRouter();
  const [register, setRegister] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const submitting = useRef(false);
  const active = useRef(true);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    active.current = true;
    return () => {active.current = false;};
  }, []);
  useEffect(() => {if (error) errorRef.current?.focus();}, [error]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (submitting.current) return;
    const invalid: Partial<Record<Field, string>> = {};
    if (register && [...name.trim()].length < 3) invalid.name = "Adınızı ve soyadınızı en az 3 karakterle yazın.";
    if (!email.trim()) invalid.email = "E-posta adresinizi yazın.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) invalid.email = "Geçerli bir e-posta adresi yazın. Örnek: ad@kurum.com";
    if (!password) invalid.password = "Şifrenizi yazın.";
    else if (register) {const issue=passwordIssue(password);if(issue)invalid.password=issue;}
    setErrors(invalid);
    setError("");
    const first = (["name", "email", "password"] as const).find(field => invalid[field]);
    if (first) {
      ({name: nameRef, email: emailRef, password: passwordRef})[first].current?.focus();
      return;
    }
    submitting.current = true;
    setPending(true);
    try {
      const session = register ? await api.register(name.trim(), email.trim(), password) : await api.login(email.trim(), password);
      if (!active.current) return;
      writeSession(session);
      setRedirecting(true);
      router.replace(session.role === "recruiter" ? "/ik" : "/aday/ozet");
    } catch (err) {
      if (!active.current) return;
      setError(err instanceof Error ? err.message : "İşlem tamamlanamadı. Lütfen yeniden deneyin.");
      submitting.current = false;
      setPending(false);
    }
  }

  function switchMode() {
    if (submitting.current) return;
    setRegister(!register);
    setError("");
    setErrors({});
    setPassword("");
    setVisible(false);
    requestAnimationFrame(() => {
      window.scrollTo({top:0,left:0,behavior:"instant"});
      (register ? emailRef : nameRef).current?.focus({preventScroll:true});
    });
  }

  return <main id="main-content" className="auth-layout auth-entry">
    <section className="auth-story">
      <Brand/>
      <div className="auth-story-copy"><p className="eyebrow">BİR SONRAKİ ADIMINIZ</p><h2>Deneyimden<br/><em>yetkinliğe.</em></h2><p>Başvurularınızı ve mesleki hazırlığınızı tek bir çalışma alanından yönetin.</p></div>
      <Link href="/" className="text-action">← Ana sayfaya dönün</Link>
    </section>
    <section className="auth-form-area" aria-labelledby="auth-title">
      <form onSubmit={submit} className="auth-form" noValidate aria-busy={pending}>
        <p className="eyebrow">{register ? "ADAY KAYDI" : "ÇALIŞMA ALANINIZ"}</p>
        <h1 id="auth-title">{register ? "Hesabınızı oluşturun" : "Tekrar hoş geldiniz"}</h1>
        <p className="auth-intro text-muted">{register ? "Pozisyon seçin, CV’nizi değerlendirin ve başvurunuzu takip edin." : "Aday veya İK hesabınızla çalışma alanınıza giriş yapın."}</p>
        <fieldset disabled={pending} className="auth-fields">
          {register && <>
            <label htmlFor="name">Ad soyad</label>
            <input ref={nameRef} id="name" name="name" autoComplete="name" value={name} onBlur={()=>setName(personName(name))} onChange={e => setName(e.target.value)} minLength={3} maxLength={120} required aria-invalid={!!errors.name} aria-describedby={errors.name ? "name-error" : undefined}/>
            {errors.name && <p id="name-error" className="auth-field-error">{errors.name}</p>}
          </>}
          <label htmlFor="email">E-posta adresi</label>
          <input ref={emailRef} id="email" name="email" type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} value={email} onChange={e => setEmail(e.target.value)} maxLength={180} required aria-invalid={!!errors.email} aria-describedby={errors.email ? "email-error" : undefined}/>
          {errors.email && <p id="email-error" className="auth-field-error">{errors.email}</p>}
          <label htmlFor="password">Şifre</label>
          <div className="auth-password">
            <input ref={passwordRef} id="password" name="password" type={visible ? "text" : "password"} autoComplete={register ? "new-password" : "current-password"} autoCapitalize="none" spellCheck={false} value={password} onChange={e => {setPassword(e.target.value);setErrors(old=>({...old,password:undefined}));}} minLength={register ? 8 : 1}  required aria-invalid={!!errors.password} aria-describedby={[register ? "password-help" : "", errors.password ? "password-error" : ""].filter(Boolean).join(" ") || undefined}/>
            <button type="button" className="auth-password-toggle" aria-label={visible ? "Şifreyi gizle" : "Şifreyi göster"} aria-controls="password" aria-pressed={visible} onClick={() => setVisible(!visible)}>{visible ? "Gizle" : "Göster"}</button>
          </div>
          {register && <PasswordRules id="password-help" value={password}/>}
          {errors.password && <p id="password-error" className="auth-field-error">{errors.password}</p>}
        </fieldset>
        {error && <p ref={errorRef} tabIndex={-1} role="alert" className="auth-server-error">{error}</p>}
        <button disabled={pending} className="portal-button mt-6 w-full" type="submit">{pending ? redirecting ? "Hesabınız açılıyor…" : "İşlem yapılıyor…" : register ? "Aday hesabı oluştur" : "Giriş yap"}<span aria-hidden>↗</span></button>
        <p role="status" className="sr-only">{pending ? redirecting ? "Giriş başarılı. Çalışma alanınıza yönlendiriliyorsunuz." : "Bilgileriniz kontrol ediliyor." : ""}</p>
        {!register && <Link href="/sifremi-unuttum" className="auth-forgot">Şifremi unuttum</Link>}
        <div className="auth-switch"><span>{register ? "Zaten kayıtlı mısınız?" : "Henüz hesabınız yok mu?"}</span><button type="button" disabled={pending} onClick={switchMode}>{register ? "Giriş yapın" : "Aday hesabı oluşturun"}</button></div>
        <p className="auth-notice">İK hesapları kurum yöneticisi tarafından tanımlanır.{register && " İK hesabınız varsa giriş ekranını kullanın."}</p>
      </form>
    </section>
  </main>;
}
