import type {AnalysisExplanation as Explanation} from "@/lib/types";

const number = (value: number) => value.toLocaleString("tr-TR", {maximumFractionDigits: 2});
const labels = {direct: "CV’de metinsel kanıt", inferred: "İlişkili teknolojiden çıkarım", missing: "CV’de kanıt bulunamadı"};

export function AnalysisExplanation({report}: {report: Explanation}) {
  const scoring = report.scoring;
  return <section className="analysis-report" aria-label="CV analizinin gerekçeleri">
    <header className="analysis-heading"><p className="eyebrow">ANALİZİN DAYANAKLARI</p><h2>Puanın arkasında ne var?</h2><p>Her gereksinim için çıkarılan CV metnini inceleyin. Metinde bir becerinin geçmesi, o becerinin seviyesini veya doğruluğunu tek başına kanıtlamaz.</p></header>
    {!scoring.matches_saved_score && <p className="analysis-history" role="note">Kayıtlı puan {number(scoring.saved_score)}. Aşağıdaki açıklama CV metni ve değerlendirmeye esas ilan üzerinden hesaplandı ({number(scoring.current_score)} puan). Kayıtlı değerlendirme değiştirilmedi.</p>}
    <div className="analysis-formula">
      <h3>Puan nasıl hesaplanır?</h3>
      <dl><div><dt>Yetkinlik eşleşmesi · %{scoring.skill_weight}</dt><dd>{number(scoring.skill_value)} × {number(scoring.skill_weight / 100)} = <strong>{number(scoring.skill_contribution)} puan</strong></dd></div><div><dt>Metin benzerliği · %{scoring.text_weight}</dt><dd>{number(scoring.text_value)} × {number(scoring.text_weight / 100)} = <strong>{number(scoring.text_contribution)} puan</strong></dd></div></dl>
      <p>Toplam katkı en yakın tam sayıya yuvarlanır: <strong>{number(scoring.current_score)} / 100.</strong> Görüntülenen ara değerler iki ondalığa yuvarlanmıştır.</p>
      <details><summary>Yöntem ve sınırlar</summary><p>{report.method==="cv-text-match-v3"?"Yetkinlik puanı, her gereksinim için verilen katkıların ortalamasıdır: kullanım anlatımı bulunan eşleşme 1, yalnızca beceri beyanı 0,5, eşleşmeyen gereksinim 0 katkı verir. Kullanım anlatımı, beceriyi bir eylem ve proje, uygulama, sorgu ya da test gibi bir işle birlikte belirten ifadedir; bağımsız olarak doğrulanmış deneyim anlamına gelmez.":"Yetkinlik puanı, eşleşen gereksinim sayısının toplam gereksinim sayısına oranıdır."} Her gereksinim eşit ağırlıktadır. Doğrudan ifadeler ve aşağıda belirtilen teknoloji ilişkileri eşleşmeye katılır. Metin benzerliği, CV ile ilan metnindeki ortak kelime ve kelime gruplarını karşılaştırır; anlamı veya mesleki başarıyı doğrulamaz. Açıkça belirtilen bazı Türkçe ve İngilizce deneyim eksikliği ve öğrenme hedefleri eşleşmeden çıkarılır;{report.method==="cv-text-match-v3"&&" bu ifadelerdeki aranan beceriler metin benzerliği katkısından da çıkarılır;"} bu kurallar tüm anlatım biçimlerini anlayamaz. Alıntıyı bağlamıyla değerlendirin. Eğitim ve deneyim süresi ayrıca puanlanmaz. Bu sonuç işe alım kararı değildir.</p></details>
    </div>
    {scoring.usage_count!==undefined&&<p className="analysis-footnote">{scoring.usage_count} eşleşmede kullanım anlatımı · {scoring.mention_count??0} eşleşmede yalnızca beceri beyanı. Bu ayrım gerçek yetkinlik düzeyini doğrulamaz.</p>}
    <dl className="analysis-counts"><div><dt>Doğrudan</dt><dd>{report.direct_count}</dd></div><div><dt>Dolaylı</dt><dd>{report.inferred_count}</dd></div><div><dt>Kanıt bulunamadı</dt><dd>{report.missing_count}</dd></div></dl>
    {report.required_count === 0 && <p className="analysis-empty">Bu ilan için yetkinlik gereksinimi tanımlanmamış. Puan yalnızca metin benzerliğine dayanır; yetkinlik yeterliliğini göstermez.</p>}
    <div className="analysis-evidence-list">{report.skills.map(entry => <article key={entry.skill} className="analysis-evidence" data-status={entry.status}>
      <div className="evidence-title"><h3>{entry.skill}</h3><span>{labels[entry.status]}</span></div>
      {entry.evidence ? <><blockquote><span>{entry.evidence.before}</span><mark>{entry.evidence.match}</mark><span>{entry.evidence.after}</span></blockquote><p className="evidence-source">Çıkarılan CV metni · satır {entry.evidence.line}</p></> : <p className="evidence-missing">Bu gereksinimi destekleyen bir ifade çıkarılan CV metninde bulunamadı. Bu, adayın beceriye sahip olmadığı anlamına gelmez; belge veya değerlendirme ile doğrulanabilir.</p>}
      {entry.support_kind&&entry.support_kind!=="missing"&&<p className="evidence-source">{entry.support_kind==="usage"?"Kullanım anlatımı bulundu · tam beceri katkısı":"Yalnızca beceri beyanı · yarım beceri katkısı"}</p>}
      {entry.status === "inferred" && <p className="evidence-inference">İlişki: {entry.inference_path.join(" → ")}. En güçlü puan dayanağı olarak bu teknoloji ilişkisi kullanıldı. Yetkinlik düzeyi ayrıca doğrulanmalıdır.</p>}
    </article>)}</div>
    <p className="analysis-footnote">Alıntılar yüklenen belgeden çıkarılan metne dayanır. Satır numaraları belgenin sayfa düzenini temsil etmez. Yalnızca ilanda aranan yetkinlikler burada gösterilir.</p>
  </section>;
}
