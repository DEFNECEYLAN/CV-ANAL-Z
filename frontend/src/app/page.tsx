import Link from "next/link";
import { HiringScene } from "@/components/HiringScene";

const modules = [
  {
    title: "CV analizi",
    text: "PDF ve Word özgeçmişten yetkinlik, deneyim ve eğitim ayrılır. İlanla uyum 0-100 puanlanır.",
    icon: "cv",
  },
  {
    title: "Yetkinlik açığı",
    text: "Eksik teknik ve sosyal beceriler ayrı raporlanır. Her biri için kısa bir çalışma önerisi verilir.",
    icon: "gap",
  },
  {
    title: "Meslek sınavı",
    text: "Aday seçtiği role göre süreli sınava girer. Çoktan seçmeli, senaryo ve kod soruları otomatik puanlanır.",
    icon: "exam",
  },
];

function ModuleIcon({ kind }: { kind: string }) {
  if (kind === "cv") {
    return (
      <svg viewBox="0 0 48 48" className="icon-bob h-10 w-10" aria-hidden>
        <rect x="10" y="6" width="22" height="30" rx="2" fill="#fff" stroke="#1f4e79" />
        <rect x="16" y="10" width="16" height="28" rx="2" fill="#fff" stroke="#1c2430" />
        <rect x="20" y="16" width="8" height="2" fill="#1f4e79" />
        <rect x="20" y="21" width="10" height="2" fill="#d5dce3" />
        <rect x="20" y="25" width="8" height="2" fill="#d5dce3" />
        <path d="M22 32l2 2 5-6" fill="none" stroke="#1f4e79" strokeWidth="1.6" />
      </svg>
    );
  }
  if (kind === "gap") {
    return (
      <svg viewBox="0 0 48 48" className="h-10 w-10" aria-hidden>
        <rect className="bar bar-1" x="10" y="26" width="6" height="12" fill="#1f4e79" />
        <rect className="bar bar-2" x="20" y="18" width="6" height="20" fill="#1f4e79" />
        <rect className="bar bar-3" x="30" y="22" width="6" height="16" fill="#8a5a12" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 48 48" className="h-10 w-10" aria-hidden>
      <circle cx="24" cy="24" r="12" fill="none" stroke="#1c2430" strokeWidth="1.6" />
      <path className="clock-hand" d="M24 24V16" fill="none" stroke="#1f4e79" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export default function HomePage() {
  return (
    <div className="min-h-screen">
      <header className="border-b border-line bg-card">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-3">
          <Link href="/" className="text-sm font-semibold tracking-tight">
            CvDoJo
          </Link>
          <nav className="flex items-center gap-4 text-sm">
            <Link href="/aday" className="text-muted hover:text-ink">
              Aday
            </Link>
            <Link href="/giris" className="bg-pine px-3 py-1.5 text-white hover:bg-pine-dark">
              İK girişi
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-12">
        <div className="grid items-center gap-10 lg:grid-cols-2">
          <div className="rise">
            <p className="text-sm text-muted">İşe alım ve yetkinlik ölçümü</p>
            <h1 className="mt-2 max-w-xl text-3xl font-semibold tracking-tight">
              Özgeçmişi ölçün. Mesleğe göre sınayın.
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-6 text-muted">
              CvDoJo, ilan metni ile CV’yi karşılaştırır, eksik yetkinliği listeler ve adayın seçtiği role göre
              süreli bir sınav açar. Sonuçlar İK panosunda başvuru aşamasına bağlanır.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/aday" className="bg-ink px-4 py-2 text-sm text-white">
                Kendini test et
              </Link>
              <Link href="/giris" className="border border-line bg-card px-4 py-2 text-sm">
                Aday panosu
              </Link>
            </div>
          </div>
          <div className="rise rise-late">
            <HiringScene />
          </div>
        </div>

        <section className="mt-12 grid border border-line bg-card md:grid-cols-3">
          {modules.map((item) => (
            <article key={item.title} className="border-b border-line p-5 last:border-b-0 md:border-r md:border-b-0 md:last:border-r-0">
              <ModuleIcon kind={item.icon} />
              <h2 className="mt-3 text-sm font-semibold">{item.title}</h2>
              <p className="mt-2 text-sm leading-6 text-muted">{item.text}</p>
            </article>
          ))}
        </section>
      </main>
    </div>
  );
}
