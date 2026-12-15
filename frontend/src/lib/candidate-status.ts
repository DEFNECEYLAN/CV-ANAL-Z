import {formatDateTime} from "./dates";
export const candidateStages=[{value:"basvuru",label:"Başvuru alındı"},{value:"on_eleme",label:"Ön değerlendirme"},{value:"sinav",label:"Mesleki değerlendirme"},{value:"mulakat",label:"Görüşme"},{value:"teklif",label:"Teklif"},{value:"elendi",label:"Olumsuz sonuçlandı"},{value:"geri_cekildi",label:"Geri çekildi"}];
export const candidateStage=(stage:string)=>candidateStages.find(item=>item.value===stage)?.label||"Durum bilgisi bekleniyor";
export const candidateDate=(value:string)=>formatDateTime(value);
