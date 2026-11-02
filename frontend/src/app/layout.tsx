import type { Metadata } from "next";
import { IBM_Plex_Sans } from "next/font/google";
import "./globals.css";

const plex = IBM_Plex_Sans({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600"],
  variable: "--font-plex",
});

export const metadata: Metadata = {
  title: "CvDoJo — Akıllı İşe Alım",
  description: "CV ayrıştırma, yetkinlik açığı ve mesleğe göre kendini test etme.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="tr" className={`${plex.variable} h-full`}>
      <body className="min-h-full antialiased" style={{ fontFamily: "var(--font-plex), sans-serif" }}>
        {children}
      </body>
    </html>
  );
}
