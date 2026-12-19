import {candidateStage} from "@/lib/candidate-status";
const steps=[{id:"basvuru",label:"Başvuru"},{id:"on_eleme",label:"İnceleme"},{id:"sinav",label:"Değerlendirme"},{id:"mulakat",label:"Görüşme"},{id:"teklif",label:"Teklif"}];
export function ApplicationProgress({stage}:{stage:string}){
 const current=steps.findIndex(item=>item.id===stage);
 if(current<0)return <p className="application-terminal" data-stage={stage}>Süreç durumu: {candidateStage(stage)}</p>;
 return <ol className="application-progress" aria-label={`Başvuru aşaması: ${candidateStage(stage)}`}>{steps.map((step,index)=><li key={step.id} aria-current={index===current?"step":undefined} data-reached={index<=current}><span aria-hidden="true"/><span>{step.label}</span></li>)}</ol>;
}
