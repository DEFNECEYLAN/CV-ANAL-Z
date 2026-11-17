"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, writeSession } from "@/lib/api";
import { NotificationBadge } from "@/components/NotificationBadge";
import type { Session } from "@/lib/types";

const links = [
  { href: "/ik", label: "Pano" },
  { href: "/ik/ilanlar", label: "İlanlar" },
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
    <div className="min-h-screen lg:grid lg:grid-cols-[230px_minmax(0,1fr)]">
      <aside className="flex flex-col border-b border-line bg-card px-5 py-6 lg:min-h-screen lg:border-r lg:border-b-0">
        <Link href="/" className="text-sm font-semibold tracking-tight">
          CvDoJo
        </Link>
        <p className="mt-1 text-sm text-muted">{session.name}</p>
        <nav className="mt-8 flex gap-2 lg:flex-col">
          {links.map((link) => {
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`rounded-full px-4 py-2 text-sm ${active ? "bg-pine text-white" : "hover:bg-sand"}`}
                aria-current={active ? "page" : undefined}
              >
                {link.label}
              </Link>
            );
          })}
          <NotificationBadge href="/ik/bildirimler"/>
        </nav>
        <button
          type="button"
          onClick={async () => {
            await api.logout();
            writeSession(null);
            router.push("/");
          }}
          className="mt-6 text-left text-sm text-muted lg:mt-auto"
        >
          Çıkış
        </button>
      </aside>
      <div className="min-w-0 px-5 py-6 lg:px-8">{children}</div>
    </div>
  );
}
