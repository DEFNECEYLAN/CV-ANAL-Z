"use client";
import Link from "next/link";
import {useEffect,useState} from "react";
import {useRouter} from "next/navigation";
import {api,ApiError} from "@/lib/api";
import type {CandidateProfile} from "@/lib/types";
import {CandidatePortfolio,profileUpdated} from "@/components/CandidatePortfolio";

export default function MyProfilePreview(){
 const router=useRouter();const [profile,setProfile]=useState<CandidateProfile|null>(null);const [error,setError]=useState("");const [revision,setRevision]=useState(0);
 useEffect(()=>{let active=true;api.myProfile().then(value=>{if(active){setProfile(value);setError("");}}).catch((e:Error)=>{if(!active)return;if(e instanceof ApiError&&e.status===401)router.replace("/giris");else setError(e.message);});return()=>{active=false;};},[router,revision]);
 return <div className="profile-page profile-readonly"><Link href="/aday/ozet" className="flow-back">← Özetime dön</Link><header className="profile-page-heading"><div><p className="eyebrow">KAYDEDİLEN PROFİLİNİZ</p><h1>Profil önizlemem</h1><p>Mesleki bilgilerinizin, projelerinizin, sertifikalarınızın ve dillerinizin kaydedilmiş görünümü.</p></div><Link href="/aday/profil" className="review-more">Profilim bölümüne git ↗</Link></header>{error?<div role="alert" className="candidate-message"><p>{error}</p><button type="button" className="review-more" onClick={()=>{setError("");setRevision(value=>value+1);}}>Yeniden dene</button></div>:profile?<section className="profile-preview" aria-label="Kaydedilen aday profili"><p className="portfolio-freshness">{profile.share_with_recruiters?"Başvurularınız üzerinden İK ile paylaşılıyor":"İK ile paylaşım kapalı"}{profile.updated_at?` · Son kayıt: ${profileUpdated(profile.updated_at)} · Türkiye saati`:""}</p><CandidatePortfolio profile={profile}/></section>:<p role="status" className="portfolio-empty">Profiliniz yükleniyor…</p>}</div>;
}
