"use client";
import Link from "next/link";
import "@/components/workflow.css";
import "./candidate-header.css";
import {PositionIcon} from "@/components/PositionIcon";
import {usePathname,useRouter} from "next/navigation";
import {useEffect,useState} from "react";
import {api,ApiError,writeSession} from "@/lib/api";
import {NotificationBadge} from "@/components/NotificationBadge";
import type {Session} from "@/lib/types";

export default function CandidateLayout({children}:{children:React.ReactNode}){
 const router=useRouter();const pathname=usePathname();const [session,setSession]=useState<Session|null>(null);const [error,setError]=useState("");const [retry,setRetry]=useState(0);const [leaving,setLeaving]=useState(false);
 useEffect(()=>{let active=true;api.me().then(current=>{if(!active)return;if(current.role!=="candidate"){router.replace("/ik");return;}setSession(current);setError("");}).catch((e:Error)=>{if(!active)return;if(e instanceof ApiError&&e.status===401)router.replace("/giris");else setError(e.message);});return()=>{active=false;};},[router,retry]);
 async function logout(){setLeaving(true);try{await api.logout();writeSession(null);router.replace("/giris");}catch(e){setError(e instanceof Error?e.message:"Oturum kapatılamadı.");}finally{setLeaving(false);}}
 if(!session)return <main className="candidate-shell"><p role={error?"alert":"status"}>{error||"Oturum kontrol ediliyor…"}</p>{error&&<button className="review-more" onClick={()=>setRetry(v=>v+1)}>Yeniden dene</button>}</main>;
 const initials=session.name.trim().split(/\s+/).slice(0,2).map(part=>part[0]).join("").toLocaleUpperCase("tr");
 const profileArea=["/aday/profil","/aday/cvler","/aday/ayarlar","/aday/analiz"].some(path=>pathname.startsWith(path));
 return <div className="candidate-shell"><header className="candidate-header"><Link href="/" className="wordmark">CvDoJo</Link><nav aria-label="Aday çalışma alanı"><Link href="/aday" aria-current={pathname==="/aday"||pathname==="/aday/kaydedilenler"?"page":undefined}><PositionIcon kind="role"/><span>Pozisyonlar</span></Link><Link href="/aday/basvurular" aria-current={pathname.startsWith("/aday/basvurular")||["/aday/taslaklar","/aday/mulakatlar","/aday/ozet"].includes(pathname)?"page":undefined}><PositionIcon kind="document"/><span>Başvurularım</span></Link><Link href="/aday/profil" aria-current={profileArea?"page":undefined}><svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="12" cy="8" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/></svg><span>Profilim</span></Link></nav><div className="candidate-header-account"><Link href="/aday/profil" className="candidate-profile-link" aria-label={`${session.name} — profilimi aç`} title="Profilimi aç"><span className="candidate-avatar" aria-hidden="true">{initials}</span><span className="candidate-profile-name">{session.name}</span></Link><NotificationBadge href="/aday/bildirimler"/><details className="candidate-tools"><summary>Diğer</summary><div><Link href="/aday/ozet">Özetim</Link><button type="button" disabled={leaving} onClick={()=>void logout()}>{leaving?"Kapatılıyor…":"Oturumu kapat"}</button></div></details></div></header>{profileArea&&<nav className="flow-resources" aria-label="Profil ve belgeler">{[["/aday/profil","Profil bilgilerim"],["/aday/cvler","CV Kütüphanem"],["/aday/analiz","CV Analizi"],["/aday/ayarlar","Hesap ayarları"]].map(([href,label])=><Link key={href} href={href} aria-current={pathname===href?"page":undefined}>{label}</Link>)}</nav>}{error&&<p role="alert" className="review-error">{error}</p>}<main>{children}</main></div>;
}
