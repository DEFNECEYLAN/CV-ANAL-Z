"use client";
import Link from "next/link";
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
 return <div className="candidate-shell"><header className="candidate-header"><Link href="/" className="wordmark">CvDoJo</Link><nav aria-label="Aday çalışma alanı"><Link href="/aday/ozet" aria-current={pathname==="/aday/ozet"?"page":undefined}>Özetim</Link><Link href="/aday" aria-current={(pathname==="/aday"||pathname==="/aday/kaydedilenler")?"page":undefined}>Pozisyonlar</Link><Link href="/aday/basvurular" aria-current={(pathname.startsWith("/aday/basvurular")||pathname==="/aday/taslaklar")?"page":undefined}>Başvurularım</Link><Link href="/aday/mulakatlar" aria-current={pathname==="/aday/mulakatlar"?"page":undefined}>Mülakatlarım</Link><Link href="/aday/profil" aria-current={pathname==="/aday/profil"?"page":undefined}>Profilim</Link><Link href="/aday/cvler" aria-current={pathname==="/aday/cvler"?"page":undefined}>CV Kütüphanem</Link><Link href="/aday/analiz" aria-current={pathname.startsWith("/aday/analiz")?"page":undefined}>CV Analizi</Link></nav><div><Link href="/aday/profil" className="candidate-profile-link" aria-label={`${session.name} — profilimi aç`} aria-current={pathname==="/aday/profil"?"page":undefined} title="Profilimi aç">{session.name}</Link><Link href="/aday/ayarlar" aria-current={pathname==="/aday/ayarlar"?"page":undefined}>Hesap ayarları</Link><NotificationBadge href="/aday/bildirimler"/><button type="button" disabled={leaving} onClick={()=>void logout()}>{leaving?"Kapatılıyor…":"Oturumu kapat"}</button></div></header>{error&&<p role="alert" className="review-error">{error}</p>}<main>{children}</main></div>;
}
