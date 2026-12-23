"use client";
import Link from "next/link";
import {useEffect,useRef} from "react";
import {usePathname} from "next/navigation";
import {personName} from "@/lib/person-name";
import type {Session} from "@/lib/types";

export function WorkspaceAccountMenu({session,leaving,onLogout}:{session:Session;leaving:boolean;onLogout:()=>void}){
 const menu=useRef<HTMLDetailsElement>(null);const pathname=usePathname();const candidate=session.role==="candidate";
 useEffect(()=>{menu.current?.removeAttribute("open");},[pathname]);
 useEffect(()=>{const close=(event:PointerEvent)=>{if(menu.current&&!menu.current.contains(event.target as Node))menu.current.open=false;};const escape=(event:KeyboardEvent)=>{if(event.key==="Escape"&&menu.current?.open){menu.current.open=false;menu.current.querySelector("summary")?.focus();}};document.addEventListener("pointerdown",close);document.addEventListener("keydown",escape);return()=>{document.removeEventListener("pointerdown",close);document.removeEventListener("keydown",escape);};},[]);
 return <details ref={menu} className="workspace-account-menu"><summary title={personName(session.name)} aria-label={`${personName(session.name)} — kullanıcı menüsü`}><span>{personName(session.name)}</span><svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.5"/></svg></summary><div className="workspace-account-options"><Link href={candidate?"/aday/profil/onizleme":"/ik/ayarlar#account-profile"}>{candidate?"Profilimi önizle":"Profilim"}</Link><Link href={candidate?"/aday/ayarlar":"/ik/ayarlar"}>Hesap ayarları</Link><button type="button" disabled={leaving} onClick={onLogout}>{leaving?"Kapatılıyor…":"Oturumu kapat"}</button></div></details>;
}
