"use client";
import {OPEN_PRIVACY_NOTICE} from "@/lib/privacy-notice";
export function SiteFooter(){return <footer className="site-footer"><div><p>Defne Ceylan tarafından geliştirildi</p><button type="button" onClick={()=>window.dispatchEvent(new Event(OPEN_PRIVACY_NOTICE))}>KVKK bilgilendirmesi</button></div></footer>;}
