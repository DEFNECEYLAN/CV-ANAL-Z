import Link from "next/link";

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
            <h1>Deneyiminizi<br />anlamlandırın.<br /><em>Potansiyelinizi görün.</em></h1>
            <p className="hero-description">Özgeçmişiniz, hedeflediğiniz rol ve mesleki yetkinlikleriniz. İşe hazırlık sürecinizi tek bir yerde, somut değerlendirmelerle yönetin.</p>
            <div className="hero-actions"><Link href="/aday" className="portal-button">Pozisyonları inceleyin <span aria-hidden>↗</span></Link><Link href="/giris" className="text-action">İK çalışma alanı <span aria-hidden>→</span></Link></div>
            <p className="hero-footnote">CV analizi · Yetkinlik gelişimi · Mesleki değerlendirme</p>
          </div>
          <aside className="process-sheet" aria-label="Değerlendirme süreci">
            <div className="sheet-top"><span>DEĞERLENDİRME ÇERÇEVESİ</span><span>CV / 01</span></div>
            <div className="sheet-title"><span className="document-mark" aria-hidden>↗</span><div><p>Her deneyimin</p><h2>bir karşılığı var.</h2></div></div>
            <p className="sheet-description">Bir puanın ötesinde; güçlü yönlerinizi ve gelişim alanlarınızı birlikte değerlendirin.</p>
            <div className="sheet-row"><span className="sheet-number">01</span><div><h3>Özgeçmiş & pozisyon</h3><p>Deneyim, eğitim ve beceri eşleşmesi</p></div><span aria-hidden>↗</span></div>
            <div className="sheet-row"><span className="sheet-number">02</span><div><h3>Yetkinlik haritası</h3><p>Karşılanan gereksinimler ve gelişim alanları</p></div><span aria-hidden>↗</span></div>
            <div className="sheet-row"><span className="sheet-number">03</span><div><h3>Mesleki değerlendirme</h3><p>Role özel sorular ve süreli ölçüm</p></div><span aria-hidden>↗</span></div>
            <div className="sheet-bottom"><span>DAHA BİLİNÇLİ BİR SONRAKİ ADIM.</span><span aria-hidden>↘</span></div>
          </aside>
        </section>

        <section id="surec" className="process-section">
          <div className="section-heading"><p className="eyebrow">SÜREÇ</p><h2>Hedefinizden başlayın.</h2><p>Başvurudan değerlendirmeye, izlenebilir bir yol.</p></div>
          <div className="process-columns">{steps.map(([number,title,text]) => <article key={number}><span className="step-number">{number}</span><h3>{title}</h3><p>{text}</p></article>)}</div>
        </section>
        <section className="recruiter-strip"><div><p className="eyebrow">İNSAN KAYNAKLARI İÇİN</p><h2>Adayları aynı çerçevede değerlendirin.</h2><p>İlanları, CV uyumunu ve değerlendirme sonuçlarını başvuru aşamalarıyla birlikte takip edin.</p></div><Link href="/giris" className="portal-button outline">İK paneline giriş <span aria-hidden>↗</span></Link></section>
      </main>
      <footer className="portal-footer"><Link href="/" className="wordmark">CvDoJo</Link><p>İşe hazırlık ve yetkinlik değerlendirme platformu</p><span>Analizler karar destek amacı taşır.</span></footer>
    </div>
  );
}
