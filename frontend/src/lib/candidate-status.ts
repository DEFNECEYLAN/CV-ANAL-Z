import {formatDateTime} from "./dates";
export const candidateStages=[{value:"basvuru",label:"Başvuru alındı"},{value:"on_eleme",label:"Ön değerlendirme"},{value:"sinav",label:"Mesleki değerlendirme"},{value:"mulakat",label:"Görüşme"},{value:"teklif",label:"Teklif"},{value:"elendi",label:"Olumsuz sonuçlandı"},{value:"geri_cekildi",label:"Geri çekildi"}];
export const candidateStage=(stage:string)=>candidateStages.find(item=>item.value===stage)?.label||"Durum bilgisi bekleniyor";
export const candidateDate=(value:string)=>formatDateTime(value);
export function candidateStageHint(stage:string){
 const hints:Record<string,string>={
  basvuru:"Başvurunuz kaydedildi. İK ekibinin değerlendirmesini bu ekrandan takip edebilirsiniz.",
  on_eleme:"Başvurunuz ön değerlendirme aşamasında. İK ekibinin paylaştığı mesajları başvuru ayrıntılarından kontrol edebilirsiniz.",
  sinav:"Atanan bir değerlendirme varsa aşağıdaki bağlantıdan açabilirsiniz. Tamamlanan sonuçlarınız başvuru kaydınızda korunur.",
  mulakat:"Görüşme aşamasındasınız. Planlanan bir görüşme varsa tarihini ve yanıt seçeneklerini başvuru ayrıntılarında görebilirsiniz.",
  teklif:"Başvurunuz teklif aşamasında. İK ekibinin sizinle paylaştığı bilgileri ve mesajları başvuru ayrıntılarından kontrol edin.",
  elendi:"Bu başvurunun değerlendirmesi olumsuz sonuçlandı. Kaydedilen CV analizinizi inceleyebilir ve diğer pozisyonlara bakabilirsiniz.",
  geri_cekildi:"Bu başvuruyu geri çektiniz. Başvuru kaydınız ve tamamlanmış değerlendirmeleriniz korunur.",
 };
 return hints[stage]??"Güncel durum bilgisi için başvuru ayrıntılarını kontrol edin.";
}
