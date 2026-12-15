"use client";

import Link from "next/link";
import {useRecruiterReturnPath} from "@/components/useRecruiterReturnPath";
import {useSearchParams} from "next/navigation";
import {useEffect, useState} from "react";
import {api} from "@/lib/api";
import {stageLabel, type CandidateComparison, type ComparisonCandidate, type AnalysisExplanation} from "@/lib/types";

const format = (value: number | null) => value === null ? "—" : value.toLocaleString("tr-TR",{maximumFractionDigits:1});
const evidenceLabels = {direct:"Doğrudan metinsel kanıt",inferred:"İlişkili teknolojiden çıkarım",missing:"CV’de kanıt bulunamadı"};

function EvidenceCell({entry}: {entry: AnalysisExplanation["skills"][number] | undefined}) {
  if (!entry) return <p className="text-muted">Bu gereksinim başvurunun ilan koşullarında yer almıyor.</p>;
  return <div className="comparison-evidence" data-status={entry.status}><span className="comparison-evidence-status">{evidenceLabels[entry.status]}</span>
    {entry.evidence && <details><summary>CV kanıtını göster</summary><blockquote>{entry.evidence.before}<mark>{entry.evidence.match}</mark>{entry.evidence.after}</blockquote><p>Çıkarılan metin · satır {entry.evidence.line}</p>{entry.status === "inferred" && <p>İlişki: {entry.inference_path.join(" → ")}. Beceri düzeyi ayrıca doğrulanmalı.</p>}</details>}
    {entry.status === "missing" && <p>Becerinin adayda bulunmadığı anlamına gelmez; görüşmede doğrulayın.</p>}
  </div>;
}

function ExamResult({candidate}: {candidate: ComparisonCandidate}) {
  if (candidate.exam_score !== null) return <><strong>{format(candidate.exam_score)} / 100</strong><span className="comparison-cell-note">Tamamlanan değerlendirme</span></>;
  const status = candidate.exam_status === "started" ? "Devam ediyor" : candidate.exam_status === "ready" ? "Henüz başlanmadı" : "Sınav atanmamış";
  return <span className="text-muted">{status}<span className="comparison-cell-note">Puan bulunmaması sıfır puan değildir.</span></span>;
}

export function CandidateComparisonView() {
  const params = useSearchParams();
  const returnTo=useRecruiterReturnPath();
  const selection = params.get("adaylar") || "";
  const [result, setResult] = useState<{selection: string; data?: CandidateComparison; error?: string} | null>(null);
  const valid = /^\d+(,\d+){1,2}$/.test(selection) && new Set(selection.split(",")).size === selection.split(",").length && selection.split(",").every(id => Number.isSafeInteger(Number(id)) && Number(id) > 0);
  useEffect(() => {
    if (!valid) return;
    let active = true;
    api.compareApplications(selection.split(",").map(Number)).then(data => {if (active) setResult({selection,data});}).catch((error: Error) => {if (active) setResult({selection,error:error.message});});
    return () => {active = false;};
  }, [selection,valid]);
  const current = result?.selection === selection ? result : null;
  const error = !valid ? "Karşılaştırmak için aday panosundan aynı pozisyona başvuran 2 veya 3 adayı seçin." : current?.error;
  const data = current?.data;
  return <div className="comparison-page">
    <Link href={returnTo} className="text-sm text-muted">← Aday panosuna dön</Link>
    <header className="comparison-page-heading"><p className="eyebrow">İNSAN KAYNAKLARI · KARAR DESTEĞİ</p><h1>Aday karşılaştırması</h1><p>{data ? `${data.job.title} · ${data.candidates.length} başvuru` : "Aynı pozisyonun gereksinimlerini yan yana inceleyin."}</p></header>
    {error ? <div className="comparison-error" role="alert"><p>{error}</p><Link href={returnTo} className="text-pine underline underline-offset-4">Seçimi yeniden yapın</Link></div> : !data ? <p role="status" className="text-sm text-muted">Karşılaştırma hazırlanıyor…</p> : <>
      <div className="comparison-notice"><strong>Son kararı kanıtlarla birlikte değerlendirin.</strong><p>CV puanları metinsel eşleşmeyi gösterir. Sınav soruları ve kapsamı adaylar arasında farklı olabilir; puanlar tek başına eşdeğer ölçüm veya sıralama sayılmaz. Gereksinimler her başvurunun saklanan ilan koşullarına dayanır. Farklı ilan sürümlerinin gereksinimleri farklı olabilir; puanları bu bağlamda inceleyin.</p></div>
      <p className="comparison-scroll-hint">Dar ekranlarda tabloyu yatay kaydırabilirsiniz. Adaylar seçim sırasıyla gösterilir.</p>
      <div className="comparison-table-scroll" role="region" aria-label="Aday karşılaştırma tablosu" tabIndex={0}>
        <table className="comparison-table"><caption className="sr-only">{data.job.title} pozisyonuna başvuran adayların CV, sınav ve yetkinlik karşılaştırması</caption><thead><tr><th scope="col">Değerlendirme ölçütü</th>{data.candidates.map(candidate => <th scope="col" key={candidate.id}><Link href={`/ik/aday/${candidate.id}`}>{candidate.full_name} <span aria-hidden>↗</span></Link><span className="comparison-cell-note">Başvuru #{candidate.id} · İlan sürümü {candidate.job_basis.version??"bilinmiyor"}</span>{candidate.job_basis.source!=="submission"&&<span className="comparison-cell-note">Eski kayıt: başvuru anındaki koşullar doğrulanamıyor.</span>}</th>)}</tr></thead>
          <tbody>
            <tr><th scope="row">Başvuru aşaması</th>{data.candidates.map(c => <td key={c.id}>{stageLabel(c.stage)}</td>)}</tr>
            <tr><th scope="row">Kayıtlı CV uyumu<span className="comparison-cell-note">%70 yetkinlik · %30 metin</span></th>{data.candidates.map(c => <td key={c.id}><strong className="comparison-score">{format(c.score)}</strong><span className="text-muted"> / 100</span>{!c.explanation.scoring.matches_saved_score && <p className="comparison-snapshot-note">İlan koşullarıyla hesap: {format(c.explanation.scoring.current_score)}. Kayıtlı puan değiştirilmedi.</p>}</td>)}</tr>
            <tr><th scope="row">Kayıtlı yetkinlik eşleşmesi</th>{data.candidates.map(c => <td key={c.id}>{format(c.skill_score)} / 100</td>)}</tr>
            <tr><th scope="row">Kayıtlı metin benzerliği</th>{data.candidates.map(c => <td key={c.id}>{format(c.semantic_score)} / 100</td>)}</tr>
            <tr><th scope="row">Sınav sonucu</th>{data.candidates.map(c => <td key={c.id}><ExamResult candidate={c} /></td>)}</tr>
            <tr><th scope="row">Birleşik puan<span className="comparison-cell-note">%60 CV · %40 sınav</span></th>{data.candidates.map(c => <td key={c.id}>{c.composite_score === null ? <span className="text-muted">Sınav tamamlanınca hesaplanır</span> : `${format(c.composite_score)} / 100`}</td>)}</tr>
            <tr><th scope="row">İlan koşullarına göre kanıt özeti</th>{data.candidates.map(c => <td key={c.id}><dl className="comparison-counts"><div><dt>Doğrudan</dt><dd>{c.explanation.direct_count}</dd></div><div><dt>Dolaylı</dt><dd>{c.explanation.inferred_count}</dd></div><div><dt>Kanıt yok</dt><dd>{c.explanation.missing_count}</dd></div></dl></td>)}</tr>
            <tr className="comparison-divider"><th colSpan={data.candidates.length + 1} scope="rowgroup">Pozisyonun yetkinlikleri ve CV kanıtları</th></tr>
            {data.skills.map(skill => <tr key={skill}><th scope="row">{skill}</th>{data.candidates.map(c => <td key={c.id}><EvidenceCell entry={c.explanation.skills.find(entry => entry.skill === skill)} /></td>)}</tr>)}
            {data.skills.length === 0 && <tr><td colSpan={data.candidates.length + 1}>Bu pozisyonda yetkinlik gereksinimi tanımlanmamış.</td></tr>}
            <tr className="comparison-divider"><th colSpan={data.candidates.length + 1} scope="rowgroup">Görüşmede doğrulanacak konular</th></tr>
            <tr><th scope="row">Önerilen sorular<span className="comparison-cell-note">CV’deki belirsizliklere dayanır.</span></th>{data.candidates.map(c => <td key={c.id}>{c.interview_topics.length ? <ul className="comparison-topics">{c.interview_topics.map(topic => <li key={topic.skill}><strong>{topic.skill}</strong><span>{topic.reason}</span><p>{topic.question}</p></li>)}</ul> : <p>Tüm gereksinimler için doğrudan metinsel eşleşme var. Görüşmede adayın bu becerileri kullandığı somut örnekleri ve sorumluluklarını doğrulayın.</p>}</td>)}</tr>
          </tbody>
        </table>
      </div>
      <footer className="comparison-footer"><p>Alıntılar CV’den çıkarılan metne dayanır; satırlar PDF sayfa konumu değildir. Aday detayında puanın gerekçelerini ve belgenin tamamını inceleyebilirsiniz.</p><Link href={returnTo} className="portal-button small">Seçimi değiştir <span aria-hidden>↗</span></Link></footer>
    </>}
  </div>;
}
