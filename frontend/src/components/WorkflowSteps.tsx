import Link from "next/link";
import "./workflow.css";

export function WorkflowSteps({steps,current,onSelect}:{steps:{label:string;href?:string}[];current:number;onSelect?:(step:number)=>void}){
 return <nav className="workflow-steps" aria-label="İşlem adımları"><ol>{steps.map((step,index)=><li key={step.label} aria-current={current===index+1?"step":undefined} data-complete={current>index+1}><span aria-hidden>{String(index+1).padStart(2,"0")}</span>{onSelect&&index+1<current?<button type="button" onClick={()=>onSelect(index+1)}>{step.label}</button>:step.href?<Link href={step.href}>{step.label}</Link>:<strong>{step.label}</strong>}</li>)}</ol></nav>;
}
