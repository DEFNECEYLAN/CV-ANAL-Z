"use client";
import {Brand} from "@/components/Brand";
import {WorkspaceSession} from "@/components/WorkspaceSession";
import Link from "next/link";
import "@/components/workflow.css";
import "./candidate-header.css";
import {usePathname,useRouter} from "next/navigation";
import {useEffect,useRef,useState} from "react";
import {api,ApiError,writeSession} from "@/lib/api";
import {WorkspaceAccountMenu} from "@/components/WorkspaceAccountMenu";
import {NotificationBadge} from "@/components/NotificationBadge";
import {CANDIDATE_SUMMARY_REFRESH,ACCOUNT_DETAILS_UPDATED} from "@/lib/workspace-events";
import type {Session} from "@/lib/types";
import {SESSION_RECHECK,readOwnerNeedsCheck} from "@/lib/read-cache";

export default function CandidateLayout({children}:{children:React.ReactNode}){
 const router=useRouter();const pathname=usePathname();const [session,setSession]=useState<Session|null>(null);const [error,setError]=useState("");const [retry,setRetry]=useState(0);const [leaving,setLeaving]=useState(false);
 useEffect(()=>{const refresh=()=>setRetry(value=>value+1);window.addEventListener(ACCOUNT_DETAILS_UPDATED,refresh);return()=>window.removeEventListener(ACCOUNT_DETAILS_UPDATED,refresh);},[]);
 useEffect(()=>{const recheck=(event:Event)=>{if((event as CustomEvent<{hide?:boolean}>).detail?.hide)setSession(null);setRetry(value=>value+1);};window.addEventListener(SESSION_RECHECK,recheck);return()=>window.removeEventListener(SESSION_RECHECK,recheck);},[]);
 const checkedRetry=useRef(-1);
 useEffect(()=>{const forced=checkedRetry.current!==retry;checkedRetry.current=retry;if(!forced&&!readOwnerNeedsCheck())return;let active=true;api.me().then(current=>{if(!active)return;if(current.role!=="candidate"){setSession(null);router.replace("/ik");return;}setSession(previous=>previous?.email===current.email&&previous.role===current.role&&previous.name===current.name?previous:current);setError("");}).catch((e:Error)=>{if(!active)return;if(e instanceof ApiError&&e.status===401){setSession(null);router.replace("/giris");}else setError(e.message);});return()=>{active=false;};},[router,retry,pathname]);
 async function logout(){setLeaving(true);try{await api.logout();writeSession(null);router.replace("/giris");}catch(e){setError(e instanceof Error?e.message:"Oturum kapatılamadı.");}finally{setLeaving(false);}}
 if(!session)return <main className="candidate-shell"><p role={error?"alert":"status"}>{error||"Oturum kontrol ediliyor…"}</p>{error&&<button className="review-more" onClick={()=>setRetry(v=>v+1)}>Yeniden dene</button>}</main>;
 const profileArea=["/aday/profil","/aday/cvler","/aday/ayarlar","/aday/analiz"].some(path=>pathname.startsWith(path));
 return <div className="candidate-shell"><a className="skip-link" href="#workspace-main">İçeriğe geç</a><header className="candidate-header"><Brand href="/aday/ozet" label="CvDoJo özetim" onClick={event=>{if(pathname==="/aday/ozet"&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey){window.dispatchEvent(new Event(CANDIDATE_SUMMARY_REFRESH));}}}/><nav aria-label="Aday çalışma alanı"><Link href="/aday/ozet" aria-current={pathname==="/aday/ozet"?"page":undefined}><span>Özetim</span></Link><Link href="/aday" aria-current={pathname==="/aday"?"page":undefined}><span>Pozisyonlar</span></Link><Link href="/aday/basvurular" aria-current={pathname.startsWith("/aday/basvurular")?"page":undefined}><span>Başvurularım</span></Link><Link href="/aday/profil" aria-current={profileArea?"page":undefined}><span>Profilim</span></Link></nav><div className="candidate-header-account"><NotificationBadge href="/aday/bildirimler"/><WorkspaceAccountMenu session={session} leaving={leaving} onLogout={()=>void logout()}/></div></header>{error&&<p role="alert" className="review-error">{error}</p>}<main id="workspace-main" tabIndex={-1}><WorkspaceSession session={session}>{children}</WorkspaceSession></main></div>;
}
