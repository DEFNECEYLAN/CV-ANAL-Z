import type { Metadata } from "next";
import { IBM_Plex_Sans } from "next/font/google";
import "./globals.css";
import "@/components/actions.css";
import "@/components/brand.css";
import "@/components/final-usability.css";
import "@/components/simplicity.css";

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
        {children}
      </body>
    </html>
  );
}
