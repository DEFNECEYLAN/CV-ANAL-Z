"use client";
import {Brand} from "@/components/Brand";
import Link from "next/link";
import {Suspense,useState,type FormEvent} from "react";
import {useSearchParams} from "next/navigation";
import {api} from "@/lib/api";
import "@/components/business-features.css";
import {PasswordRules} from "@/components/PasswordRules";
import {passwordIssue} from "@/lib/password-policy";
export default function Page(){return <Suspense fallback={<p>İşlem yükleniyor…</p>}><AccountAction/></Suspense>;}
function AccountAction(){
  const params=useSearchParams();const mode=params.get("islem");const [password,setPassword]=useState("");const [confirm,setConfirm]=useState("");const [busy,setBusy]=useState(false);const [done,setDone]=useState(false);const [error,setError]=useState("");
  async function submit(event:FormEvent){event.preventDefault();setError("");if(mode==="reset"){const issue=passwordIssue(password);if(issue){setError(issue);return;}}if(mode==="reset"&&password!==confirm){setError("Şifreler eşleşmiyor.");return;}const token=new URLSearchParams(window.location.hash.slice(1)).get("token")??"";if(!token){setError("Bağlantı geçersiz. Yeni bir bağlantı isteyin.");return;}setBusy(true);try{if(mode==="reset")await api.resetPassword(token,password);else if(mode==="verify")await api.verifyEmail(token);else throw Error("İşlem türü geçersiz.");window.history.replaceState(null,"",window.location.pathname);setDone(true);}catch(e){setError(e instanceof Error?e.message:"İşlem tamamlanamadı.");}finally{setBusy(false);}}
  return <main className="business-public"><Brand/><form className="business-card business-form" onSubmit={submit}><h1>{mode==="verify"?"E-posta doğrulama":"Yeni şifrenizi belirleyin"}</h1>{done?<p role="status">{mode==="verify"?"E-posta adresiniz doğrulandı.":"Şifreniz değiştirildi. Yeni şifrenizle giriş yapabilirsiniz."}</p>:<>{mode==="reset"&&<><label htmlFor="action-password">Yeni şifre</label><input id="action-password" aria-describedby="reset-password-rules" type="password" required minLength={12} maxLength={128} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)}/><PasswordRules id="reset-password-rules" value={password}/><label htmlFor="action-confirm">Yeni şifre tekrar</label><input id="action-confirm" type="password" required minLength={12} maxLength={128} autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)}/></>}<button className="portal-button small" type="submit" disabled={busy||!['reset','verify'].includes(mode??'')}>{busy?"İşleniyor…":mode==="verify"?"E-posta adresimi doğrula":"Yeni şifreyi kaydet"}</button></>}{error&&<p className="business-error" role="alert">{error}</p>}<Link href="/giris">Giriş ekranına dön ↗</Link></form></main>;
}
