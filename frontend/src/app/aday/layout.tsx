"use client";
import {Brand} from "@/components/Brand";
import {WorkspaceSession} from "@/components/WorkspaceSession";
import Link from "next/link";
import "@/components/workflow.css";
import "./candidate-header.css";
import {usePathname,useRouter} from "next/navigation";
import {useEffect,useRef,useState} from "react";
import {api,ApiError,writeSession} from "@/lib/api";
import {NotificationBadge} from "@/components/NotificationBadge";
import {CANDIDATE_SUMMARY_REFRESH,ACCOUNT_DETAILS_UPDATED} from "@/lib/workspace-events";
import type {Session} from "@/lib/types";

export default function CandidateLayout({children}:{children:React.ReactNode}){
 const router=useRouter();const pathname=usePathname();const [session,setSession]=useState<Session|null>(null);const [error,setError]=useState("");const [retry,setRetry]=useState(0);const [leaving,setLeaving]=useState(false);
 const accountMenu=useRef<HTMLDetailsElement>(null);
 useEffect(()=>{accountMenu.current?.removeAttribute("open");},[pathname]);
 useEffect(()=>{const refresh=()=>setRetry(value=>value+1);window.addEventListener(ACCOUNT_DETAILS_UPDATED,refresh);return()=>window.removeEventListener(ACCOUNT_DETAILS_UPDATED,refresh);},[]);
 useEffect(()=>{let active=true;api.me().then(current=>{if(!active)return;if(current.role!=="candidate"){router.replace("/ik");return;}setSession(current);setError("");}).catch((e:Error)=>{if(!active)return;if(e instanceof ApiError&&e.status===401)router.replace("/giris");else setError(e.message);});return()=>{active=false;};},[router,retry]);
 async function logout(){setLeaving(true);try{await api.logout();writeSession(null);router.replace("/giris");}catch(e){setError(e instanceof Error?e.message:"Oturum kapatılamadı.");}finally{setLeaving(false);}}
 if(!session)return <main className="candidate-shell"><p role={error?"alert":"status"}>{error||"Oturum kontrol ediliyor…"}</p>{error&&<button className="review-more" onClick={()=>setRetry(v=>v+1)}>Yeniden dene</button>}</main>;
 const profileArea=["/aday/profil","/aday/cvler","/aday/ayarlar","/aday/analiz"].some(path=>pathname.startsWith(path));
 return <div className="candidate-shell"><a className="skip-link" href="#workspace-main">İçeriğe geç</a><header className="candidate-header"><Brand href="/aday/ozet" label="CvDoJo özetim" onClick={event=>{if(pathname==="/aday/ozet"&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey){window.dispatchEvent(new Event(CANDIDATE_SUMMARY_REFRESH));}}}/><nav aria-label="Aday çalışma alanı"><Link href="/aday/ozet" aria-current={pathname==="/aday/ozet"?"page":undefined}><span>Özetim</span></Link><Link href="/aday" aria-current={pathname==="/aday"||pathname==="/aday/kaydedilenler"?"page":undefined}><span>Pozisyonlar</span></Link><Link href="/aday/basvurular" aria-current={pathname.startsWith("/aday/basvurular")||["/aday/taslaklar","/aday/mulakatlar"].includes(pathname)?"page":undefined}><span>Başvurularım</span></Link><Link href="/aday/profil" aria-current={profileArea?"page":undefined}><span>Profilim</span></Link></nav><div className="candidate-header-account"><Link href="/aday/profil/onizleme" className="candidate-profile-link" aria-label={`${session.name} — profilimi önizle`} title="Kaydedilen profilimi önizle"><span className="candidate-profile-name">{session.name}</span></Link><NotificationBadge href="/aday/bildirimler"/><details className="candidate-tools" ref={accountMenu}><summary>Diğer</summary><div><Link href="/aday/ayarlar">Hesap ayarları</Link><button type="button" disabled={leaving} onClick={()=>void logout()}>{leaving?"Kapatılıyor…":"Oturumu kapat"}</button></div></details></div></header>{profileArea&&<nav className="flow-resources" aria-label="Profil ve belgeler">{[["/aday/profil","Profil bilgilerim"],["/aday/cvler","CV Kütüphanem"],["/aday/analiz","CV Analizi"],["/aday/ayarlar","Hesap ayarları"]].map(([href,label])=><Link key={href} href={href} aria-current={pathname===href?"page":undefined}>{label}</Link>)}</nav>}{error&&<p role="alert" className="review-error">{error}</p>}<main id="workspace-main" tabIndex={-1}><WorkspaceSession session={session}>{children}</WorkspaceSession></main></div>;
}
