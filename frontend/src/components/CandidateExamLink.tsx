import Link from "next/link";
import type {CandidateApplicationSummary} from "@/lib/types";
export function CandidateExamLink({application}:{application:CandidateApplicationSummary}){
 if(application.exam_id==null)return <p className="candidate-exam-empty">Bu başvuruya henüz sınav atanmamış.</p>;
 if(application.exam_status==="cancelled")return <p className="candidate-exam-empty">{application.stage==="geri_cekildi"?"Başvuru geri çekildiği için değerlendirme iptal edildi.":"Bu değerlendirme iptal edildi."}</p>;
 const done=application.exam_status==="submitted";
 return <div className="candidate-exam-link"><p>{done?`Tamamlandı · ${application.exam_score??"—"} / 100`:application.exam_status==="started"?"Değerlendirme devam ediyor":"Değerlendirme atandı"}</p><Link href={`/sinav/${application.exam_id}`}>{done?"Sınav sonucunu aç":application.exam_status==="started"?"Sınava devam et":"Atanan sınava git"} <span aria-hidden>↗</span></Link></div>;
}
