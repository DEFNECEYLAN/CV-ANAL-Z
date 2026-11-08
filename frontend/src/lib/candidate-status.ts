export const candidateStages=[{value:"basvuru",label:"Başvuru alındı"},{value:"on_eleme",label:"Ön değerlendirme"},{value:"sinav",label:"Mesleki değerlendirme"},{value:"mulakat",label:"Görüşme"},{value:"teklif",label:"Teklif"},{value:"elendi",label:"Olumsuz sonuçlandı"}];
export const candidateStage=(stage:string)=>candidateStages.find(item=>item.value===stage)?.label||"Durum bilgisi bekleniyor";
export const candidateDate=(value:string)=>new Date(value).toLocaleString("tr-TR",{day:"2-digit",month:"long",year:"numeric",hour:"2-digit",minute:"2-digit",timeZone:"Europe/Bucharest"});
