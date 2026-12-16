"use client";
import "./recruiter.css";
import "./recruiter-refinement.css";
import {Brand} from "@/components/Brand";
import {WorkspaceSession} from "@/components/WorkspaceSession";
import "@/components/workflow.css";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, ApiError, writeSession } from "@/lib/api";
import { NotificationBadge } from "@/components/NotificationBadge";
import type { Session } from "@/lib/types";

const links = [
  { href: "/ik", label: "Pano" },
  { href: "/ik/ilanlar", label: "İlanlar" },
  { href: "/ik/raporlar", label: "Raporlar" },

];

export default function RecruiterLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [session, setSession] = useState<Session | null>(null);

  const [error,setError]=useState("");
  const [retry,setRetry]=useState(0);
  const [leaving,setLeaving]=useState(false);
  const accountMenu=useRef<HTMLDetailsElement>(null);
  useEffect(()=>{accountMenu.current?.removeAttribute("open");},[pathname]);
  useEffect(() => {
    let active=true;
    api.me().then(current => {
      if(!active)return;
      if (current.role !== "recruiter") {router.replace("/aday"); return;}
      writeSession(current);
      setSession(current);setError("");
    }).catch((e:Error) => {if(!active)return;if(e instanceof ApiError&&e.status===401)router.replace("/giris");else setError(e.message);});
    return()=>{active=false;};
  }, [router,retry]);
  async function logout(){if(leaving)return;setLeaving(true);setError("");try{await api.logout();writeSession(null);router.replace("/giris");}catch(e){setError(e instanceof Error?e.message:"Oturum kapatılamadı. Yeniden deneyin.");}finally{setLeaving(false);}}

  if (!session) {
    return <main className="recruiter-shell"><p role={error?"alert":"status"}>{error||"Oturum kontrol ediliyor…"}</p>{error&&<button type="button" className="review-more" onClick={()=>{setError("");setRetry(v=>v+1);}}>Yeniden dene</button>}</main>;
  }

  return (
    <div className="recruiter-shell"><a className="skip-link" href="#workspace-main">İçeriğe geç</a>
      <header className="recruiter-header">
        <Brand href="/ik" label="CvDoJo İK panosu"/>
        <nav aria-label="İK çalışma alanı">
          {links.map((link) => {
            const active = pathname === link.href || (link.href === "/ik" ? pathname.startsWith("/ik/aday/") || pathname === "/ik/karsilastir" : pathname.startsWith(link.href + "/"));
            return (
              <Link
                key={link.href}
                href={link.href}
                className="recruiter-nav-link"
                aria-current={active ? "page" : undefined}
              >
                {link.label}
              </Link>
            );
          })}
          <NotificationBadge href="/ik/bildirimler"/>
        </nav>
        <div className="recruiter-account"><span className="recruiter-identity">{session.name}</span><details className="recruiter-supplement" ref={accountMenu}><summary>Hesap ve ayarlar</summary><div><Link href="/ik/ayarlar">Hesap ayarları</Link>
        <button
          type="button"
          onClick={()=>void logout()}
          disabled={leaving}
          className="recruiter-logout"
        >
          {leaving?"Kapatılıyor…":"Çıkış"}
        </button>
        </div></details></div>
      </header>
      {error&&<p role="alert" className="review-error">{error}</p>}
      <main id="workspace-main" tabIndex={-1} className="recruiter-shell-content"><WorkspaceSession session={session}>{children}</WorkspaceSession></main>
    </div>
  );
}
