import {Suspense} from "react";
import {CVAnalysisWorkspace} from "@/components/CVAnalysisWorkspace";
export default function CVAnalysisPage(){return <Suspense fallback={<p className="candidate-message">Analiz alanı hazırlanıyor…</p>}><CVAnalysisWorkspace/></Suspense>;}
