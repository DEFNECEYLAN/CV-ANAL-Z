import Link from "next/link";
import {ProcessIcon} from "./ProcessIcon";
import {IntroductionVideo} from "./IntroductionVideo";

const steps = [
  ["01", "Rolü belirleyin", "Pozisyonun gerektirdiği becerileri ve deneyim seviyesini inceleyin."],
  ["02", "Özgeçmişi değerlendirin", "CV içeriğini pozisyonla karşılaştırın; eşleşen ve gelişime açık yetkinlikleri görün."],
  ["03", "Hazırlığınızı ölçün", "Süreli mesleki değerlendirmeyi tamamlayın ve sonuçlarınızı inceleyin."],
];

export default function HomePage() {
  return (
    <div className="portal">
      <header className="portal-header">
        <Link href="/" className="wordmark" aria-label="CvDoJo ana sayfa"><span className="brand-symbol">C<span>↗</span></span>CvDoJo<span className="brand-caption">YETKİNLİK PLATFORMU</span></Link>
        <nav aria-label="Ana gezinme"><a href="#surec" className="quiet-link">Nasıl çalışır?</a><Link href="/aday" className="quiet-link">Pozisyonlar</Link><Link href="/giris" className="portal-button small">Hesabınıza giriş <span aria-hidden>↗</span></Link></nav>
      </header>

      <main id="main-content">
        <section className="portal-hero">
          <div className="hero-copy">
            <p className="eyebrow"><span /> KARİYERİNİZİN BİR SONRAKİ ADIMI</p>
            <h1>Deneyiminizi<br />anlamlandırın.<em>Potansiyelinizi görün.</em></h1>
            <p className="hero-description">CV’nizi hedeflediğiniz pozisyonla karşılaştırın. Eşleşen becerilerinizi görün, görüşmelere hazırlanın ve başvurularınızı tek yerden takip edin.</p>
            <div className="hero-actions"><Link href="/aday" className="portal-button">Pozisyonları inceleyin <span aria-hidden>↗</span></Link><Link href="/giris" className="text-action">İK çalışma alanı <span aria-hidden>→</span></Link></div>
            <p className="hero-footnote">CV analizi · Yetkinlik gelişimi · Mesleki değerlendirme</p>
          </div>
          <aside className="process-sheet" aria-label="Değerlendirme süreci">
            <div className="sheet-top"><span>DEĞERLENDİRME YOLUNUZ</span><span>3 ADIM</span></div>
            <div className="sheet-title"><div className="cv-illustration" aria-hidden="true"><svg width="88" height="112" viewBox="0 0 88 112" fill="none"><path d="M9 3h48l22 22v82H9z" fill="white" stroke="currentColor" strokeWidth="1.4"/><path d="M57 3v23h22" stroke="currentColor" strokeWidth="1.4"/><circle cx="28" cy="29" r="7" fill="currentColor" opacity=".12"/><path d="M43 28h9M21 47h45M21 55h33M21 72h45M21 80h37M21 95h22" stroke="currentColor" strokeWidth="2" opacity=".3"/><path d="M21 55h33M21 80h37" stroke="currentColor" strokeWidth="5" opacity=".15"/><circle className="cv-proof" cx="70" cy="96" r="12" fill="var(--pine)"/><path className="cv-proof" d="m64 96 4 4 8-8" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg><span className="cv-scan-line"/></div><div><p>Her deneyimin</p><h2>bir karşılığı var.</h2><span className="sheet-caption">CV · POZİSYON · YETKİNLİK</span></div></div>
            <p className="sheet-description">Özgeçmişinizden mesleki değerlendirmeye, hazırlığınızı adım adım inceleyin.</p>
            <div className="sheet-row"><span className="sheet-number"><ProcessIcon kind="document"/><span>01</span></span><div><h3>Özgeçmiş & pozisyon</h3><p>Deneyim, eğitim ve beceri eşleşmesi</p></div></div>
            <div className="sheet-row"><span className="sheet-number"><ProcessIcon kind="skills"/><span>02</span></span><div><h3>Yetkinlik haritası</h3><p>Karşılanan gereksinimler ve gelişim alanları</p></div></div>
            <div className="sheet-row"><span className="sheet-number"><ProcessIcon kind="assessment"/><span>03</span></span><div><h3>Mesleki değerlendirme</h3><p>Role özel sorular ve süreli ölçüm</p></div></div>
            <div className="sheet-bottom"><a href="#surec">Değerlendirme adımlarını keşfedin <span aria-hidden>↘</span></a></div>
          </aside>
        </section>

        <section id="surec" className="process-section">
          <div className="section-heading"><p className="eyebrow">SÜREÇ</p><h2>Hedefinizden başlayın.</h2><p>Başvurudan değerlendirmeye, izlenebilir bir yol.</p></div>
          <div className="process-columns">{steps.map(([number,title,text]) => <article key={number}><div className="step-heading"><span className="step-number">{number}</span><ProcessIcon kind={number === "01" ? "target" : number === "02" ? "document" : "assessment"}/></div><h3>{title}</h3><p>{text}</p></article>)}</div>
          <IntroductionVideo/>
        </section>
        <section className="recruiter-strip"><div><p className="eyebrow"><ProcessIcon kind="team"/>İNSAN KAYNAKLARI İÇİN</p><h2>Adayları aynı çerçevede değerlendirin.</h2><p>İlanları, CV uyumunu ve değerlendirme sonuçlarını başvuru aşamalarıyla birlikte takip edin.</p></div><Link href="/giris" className="portal-button outline">İK paneline giriş <span aria-hidden>↗</span></Link></section>
      </main>
      <footer className="portal-footer"><Link href="/" className="wordmark">CvDoJo</Link><p>İşe hazırlık ve yetkinlik değerlendirme platformu</p><span>Analizler karar destek amacı taşır.</span></footer>
    </div>
  );
}
