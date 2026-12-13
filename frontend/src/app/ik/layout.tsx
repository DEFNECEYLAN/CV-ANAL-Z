"use client";
import "./recruiter.css";
import "./recruiter-refinement.css";
import {Brand} from "@/components/Brand";
import "@/components/workflow.css";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, writeSession } from "@/lib/api";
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

  useEffect(() => {
    api.me().then(current => {
      if (current.role !== "recruiter") {router.replace("/giris"); return;}
      writeSession(current);
      setSession(current);
    }).catch(() => router.replace("/giris"));
  }, [router]);

  if (!session) {
    return <div className="grid min-h-screen place-items-center text-sm text-muted">Oturum kontrol ediliyor…</div>;
  }

  return (
    <div className="recruiter-shell">
      <header className="recruiter-header">
        <Brand/>
        <nav aria-label="İK çalışma alanı">
          {links.map((link) => {
            const active = pathname === link.href || link.href !== "/ik" && pathname.startsWith(link.href + "/");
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
        <div className="recruiter-account"><span className="recruiter-identity">{session.name}</span><details className="recruiter-supplement"><summary>Hesap ve ayarlar</summary><div><Link href="/ik/ayarlar">Hesap ayarları</Link>
        <button
          type="button"
          onClick={async () => {
            await api.logout();
            writeSession(null);
            router.push("/");
          }}
          className="recruiter-logout"
        >
          Çıkış
        </button>
        </div></details></div>
      </header>
      <div className="recruiter-shell-content">{children}</div>
    </div>
  );
}
