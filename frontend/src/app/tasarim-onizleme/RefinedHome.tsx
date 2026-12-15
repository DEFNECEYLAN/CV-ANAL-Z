import {Brand} from "@/components/Brand";
import Link from "next/link";
import {ProcessIcon} from "./ProcessIcon";
import {IntroductionVideo} from "./IntroductionVideo";

const steps = [
  ["01", "Pozisyonunuzu seçin", "Açık pozisyonları inceleyin ve hedeflediğiniz rolün koşullarını görün."],
  ["02", "CV’nizi seçin", "Kayıtlı CV’nizi kullanın veya PDF, DOCX ya da TXT dosyanızı yükleyin."],
  ["03", "Analiz sonucunu görün", "Eşleşen yetkinlikleri ve gelişim alanlarını inceleyin. Başvurunuzu ayrıca onaylayın."],
];

export default function HomePage() {
  return (
    <div className="portal"><a className="skip-link" href="#main-content">İçeriğe geç</a>
      <header className="portal-header">
        <Brand/>
        <nav aria-label="Ana gezinme"><a href="#surec" className="quiet-link">Nasıl çalışır?</a><Link href="/aday" className="quiet-link">Pozisyonlar</Link><Link href="/giris" className="portal-button small">Hesabınıza giriş <span aria-hidden>↗</span></Link></nav>
      </header>

      <main id="main-content" tabIndex={-1}>
        <section className="portal-hero">
          <div className="hero-copy">
            <p className="eyebrow"><span /> KARİYERİNİZİN BİR SONRAKİ ADIMI</p>
            <h1>Deneyiminizi<br />anlamlandırın.<em>Potansiyelinizi görün.</em></h1>
            <p className="hero-description">Bir pozisyon seçin, CV’nizi ekleyin ve uyum sonucunuzu görün. Başvuru kararını sonucu inceledikten sonra verin.</p>
            <div className="hero-actions"><Link href="/aday" className="portal-button">Pozisyonları inceleyin <span aria-hidden>↗</span></Link><Link href="/giris" className="text-action">İK çalışma alanı <span aria-hidden>→</span></Link></div>
            <p className="hero-footnote">Analiz başvuru göndermez. Başvurmak için ayrıca onay verirsiniz.</p>
          </div>
          <aside className="process-sheet" aria-label="Analiz sonucunda görecekleriniz">
            <div className="sheet-top"><span>ANALİZ SONUCUNUZ</span><span>CV & ROL</span></div>
            <div className="sheet-title"><div className="cv-illustration" aria-hidden="true"><svg width="88" height="112" viewBox="0 0 88 112" fill="none"><path d="M9 3h48l22 22v82H9z" fill="white" stroke="currentColor" strokeWidth="1.4"/><path d="M57 3v23h22" stroke="currentColor" strokeWidth="1.4"/><circle cx="28" cy="29" r="7" fill="currentColor" opacity=".12"/><path d="M43 28h9M21 47h45M21 55h33M21 72h45M21 80h37M21 95h22" stroke="currentColor" strokeWidth="2" opacity=".3"/><path d="M21 55h33M21 80h37" stroke="currentColor" strokeWidth="5" opacity=".15"/><circle className="cv-proof" cx="70" cy="96" r="12" fill="var(--pine)"/><path className="cv-proof" d="m64 96 4 4 8-8" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg></div><div><p>CV’nizin pozisyonla</p><h2>uyumunu görün.</h2><span className="sheet-caption">CV · POZİSYON · YETKİNLİK</span></div></div>
            <p className="sheet-description">Puanın yanında eşleşen gereksinimleri ve geliştirebileceğiniz alanları birlikte inceleyin.</p>
            <div className="sheet-row"><span className="sheet-number"><ProcessIcon kind="document"/></span><div><h3>Pozisyon uyumu</h3><p>İlan gereksinimleriyle eşleşme</p></div></div>
            <div className="sheet-row"><span className="sheet-number"><ProcessIcon kind="skills"/></span><div><h3>Eşleşen yetkinlikler</h3><p>CV metnindeki beceri ve deneyimler</p></div></div>
            <div className="sheet-row"><span className="sheet-number"><ProcessIcon kind="target"/></span><div><h3>Gelişim alanları</h3><p>CV’de karşılığı bulunmayan gereksinimler</p></div></div>
            <div className="sheet-bottom"><a href="#surec">Nasıl başlayacağınızı görün <span aria-hidden>↘</span></a></div>
          </aside>
        </section>

        <section id="surec" className="process-section" aria-labelledby="home-process-title" tabIndex={-1}>
          <div className="section-heading"><p className="eyebrow">SÜREÇ</p><h2 id="home-process-title">Üç adımda CV analizi.</h2><p>Önce sonucunuzu görün, sonra başvurunuza karar verin.</p></div>
          <div className="process-columns">{steps.map(([number,title,text]) => <article key={number}><div className="step-heading"><span className="step-number">{number}</span><ProcessIcon kind={number === "01" ? "target" : number === "02" ? "document" : "skills"}/></div><h3>{title}</h3><p>{text}</p></article>)}</div>
          <IntroductionVideo/>
        </section>
        <section className="recruiter-strip"><div><p className="eyebrow"><ProcessIcon kind="team"/>İNSAN KAYNAKLARI İÇİN</p><h2>Adayları aynı çerçevede değerlendirin.</h2><p>İlanları, CV uyumunu ve değerlendirme sonuçlarını başvuru aşamalarıyla birlikte takip edin.</p></div><Link href="/giris" className="portal-button outline">İK paneline giriş <span aria-hidden>↗</span></Link></section>
      </main>
      <footer className="portal-footer"><Brand/><p>İşe hazırlık ve yetkinlik değerlendirme platformu</p><span>Analizler karar destek amacı taşır.</span></footer>
    </div>
  );
}
