import {candidateStage} from "@/lib/candidate-status";
import {stageLabel} from "@/lib/types";
const steps=[{id:"basvuru",label:"Başvuru"},{id:"on_eleme",label:"İnceleme"},{id:"sinav",label:"Değerlendirme"},{id:"mulakat",label:"Görüşme"},{id:"teklif",label:"Teklif"}];
export function ApplicationProgress({stage,audience="candidate"}:{stage:string;audience?:"candidate"|"recruiter"}){
 const current=steps.findIndex(item=>item.id===stage);
 const label=audience==="recruiter"?stageLabel(stage):candidateStage(stage);
 if(current<0)return <p className="application-terminal" data-stage={stage}>Süreç durumu: {label}</p>;
 return <ol className="application-progress" aria-label={`Başvuru aşaması: ${label}`}>{steps.map((step,index)=><li key={step.id} aria-current={index===current?"step":undefined} data-reached={index<=current}><span aria-hidden="true"/><span>{audience==="recruiter"?stageLabel(step.id):step.label}</span></li>)}</ol>;
}
