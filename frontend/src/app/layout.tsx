import type { Metadata } from "next";
import { IBM_Plex_Sans } from "next/font/google";
import "./globals.css";
import "@/components/actions.css";
import "@/components/brand.css";
import "@/components/final-usability.css";
import "@/components/simplicity.css";
import "@/components/mobile-usability.css";
import "@/components/site-chrome.css";
import "@/components/workspace-polish.css";
import {SiteFooter} from "@/components/SiteFooter";
import {PrivacyNotice} from "@/components/PrivacyNotice";
import {NavigationScroll} from "@/components/NavigationScroll";

const plex = IBM_Plex_Sans({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600"],
  variable: "--font-plex",
});

export const metadata: Metadata = {
  title: "CvDoJo | İşe Hazırlık ve Yetkinlik Değerlendirme",
  description: "Özgeçmiş analizi, yetkinlik gelişimi ve role özel mesleki değerlendirme platformu.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html data-scroll-behavior="smooth" lang="tr" className={`${plex.variable} h-full`}>
      <body className="min-h-full antialiased" style={{ fontFamily: "var(--font-plex), sans-serif" }}>
        <NavigationScroll/>
        <div className="site-content">{children}</div>
        <SiteFooter/>
        <PrivacyNotice controllerName={process.env.KVKK_CONTROLLER_NAME} contactEmail={process.env.KVKK_CONTACT_EMAIL}/>
      </body>
    </html>
  );
}
