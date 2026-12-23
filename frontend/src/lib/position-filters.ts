import type {Job} from "./types";

export function positionText(value:string){
 return value.normalize("NFKD").toLocaleLowerCase("tr-TR").replace(/\p{M}/gu,"").replace(/ı/g,"i").replace(/\s+/gu," ").trim();
}
const levels:Record<string,{label:string;order:number}>={junior:{label:"Başlangıç (Junior)",order:0},mid:{label:"Orta seviye (Mid)",order:1},senior:{label:"Kıdemli (Senior)",order:2}};
export function positionLevelLabel(value:string){return levels[positionText(value)]?.label??value.trim();}

type Filters={query?:string;department?:string;level?:string};
const workModes:Record<string,string>={onsite:"İş yerinde ofis onsite",hybrid:"Hibrit hybrid",remote:"Uzaktan remote",unspecified:""};
export function matchesPosition(job:Job,{query="",department="",level=""}:Filters){
 if(department&&positionText(job.department)!==positionText(department))return false;
 if(level&&positionText(job.level)!==positionText(level))return false;
 const words=positionText(query).split(" ").filter(Boolean);
 if(!words.length)return true;
 const text=positionText([job.title,job.department,job.location,positionLevelLabel(job.level),workModes[job.work_mode??"unspecified"],...job.skills,...(job.preferred_skills??[])].join(" "));
 return words.every(word=>text.includes(word));
}

export function positionOptions(jobs:Job[],field:"department"|"level",matching:Job[]){
 const groups=new Map<string,string>();
 for(const job of jobs){const value=job[field].trim().replace(/\s+/gu," ");if(value&&!groups.has(positionText(value)))groups.set(positionText(value),value);}
 const counts=new Map<string,number>();
 for(const job of matching){const key=positionText(job[field]);counts.set(key,(counts.get(key)??0)+1);}
 return [...groups].map(([key,value])=>({value,label:field==="level"?positionLevelLabel(value):value,count:counts.get(key)??0})).sort((a,b)=>field==="level"?(levels[positionText(a.value)]?.order??99)-(levels[positionText(b.value)]?.order??99)||a.label.localeCompare(b.label,"tr"):a.label.localeCompare(b.label,"tr"));
}
