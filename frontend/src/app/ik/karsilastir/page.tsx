import {Suspense} from "react";
import {CandidateComparisonView} from "@/components/CandidateComparisonView";

export default function ComparisonPage() {
  return <Suspense fallback={<p className="text-sm text-muted">Karşılaştırma hazırlanıyor…</p>}><CandidateComparisonView /></Suspense>;
}
