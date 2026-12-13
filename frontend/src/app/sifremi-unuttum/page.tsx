"use client";
import {Brand} from "@/components/Brand";
import Link from "next/link";
import {useEffect,useState,type FormEvent} from "react";
import {api} from "@/lib/api";
import "@/components/business-features.css";
export default function ForgotPassword(){
  const [email,setEmail]=useState("");const [ready,setReady]=useState<boolean|null>(null);const [busy,setBusy]=useState(false);const [error,setError]=useState("");const [message,setMessage]=useState("");
  useEffect(()=>{api.emailService().then(data=>setReady(data.available)).catch((e:Error)=>setError(e.message));},[]);
  async function submit(event:FormEvent){event.preventDefault();setBusy(true);setError("");try{setMessage((await api.requestPasswordReset(email)).message);}catch(e){setError(e instanceof Error?e.message:"İşlem tamamlanamadı.");}finally{setBusy(false);}}
  return <main className="business-public"><Brand/><form className="business-card business-form" onSubmit={submit}><p className="eyebrow">HESAP ERİŞİMİ</p><h1>Şifrenizi sıfırlayın</h1><p>Hesabınıza bağlı e-posta adresini yazın. Bilgiler uygunsa süreli bir sıfırlama bağlantısı gönderilir.</p>{ready===false&&<p role="status" className="business-notice">E-posta gönderimi henüz yapılandırılmadı. Hesap erişimi için kurum yöneticinizle iletişime geçin.</p>}<label htmlFor="reset-email">E-posta adresi</label><input id="reset-email" type="email" autoComplete="email" required maxLength={180} value={email} onChange={e=>setEmail(e.target.value)}/><button type="submit" className="portal-button small" disabled={busy||ready!==true}>{busy?"İşleniyor…":"Sıfırlama bağlantısı iste"}</button>{error&&<p role="alert" className="business-error">{error}</p>}{message&&<p role="status" className="business-notice">{message}</p>}<Link href="/giris">Giriş ekranına dön ↗</Link></form></main>;
}
