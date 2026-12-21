"use client";
import {useEffect,useRef,useState,type FormEvent} from "react";
import {api} from "@/lib/api";
import {STAGES,stageLabel,type Application} from "@/lib/types";

export function StageChangeDialog({candidate,stage,chooseStage=false,onSaved,onCancel}:{candidate:Pick<Application,"id"|"full_name"|"stage">;stage:string;chooseStage?:boolean;onSaved:(item:Application)=>void;onCancel:()=>void}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const requestId=useRef<string|null>(null);
  const locked=useRef(false);
  const [target,setTarget]=useState(stage);
  const [reason,setReason]=useState("");const [error,setError]=useState("");const [saving,setSaving]=useState(false);
  useEffect(()=>{const element=dialog.current;element?.showModal();return()=>element?.close();},[]);
  async function submit(event:FormEvent){
    event.preventDefault();if(locked.current)return;
    if(!STAGES.some(item=>item.id===target&&item.id!=="geri_cekildi")||target===candidate.stage){setError("Geçerli, farklı bir aşama seçin.");return;}
    if(reason.trim().length<10){setError("Aşama değişikliği için en az 10 karakterlik gerekçe yazın.");return;}
    locked.current=true;setSaving(true);setError("");requestId.current ??=crypto.randomUUID();
    try {const updated=await api.setStage("",candidate.id,{stage:target,expected_stage:candidate.stage,reason,request_id:requestId.current});onSaved(updated);}
    catch(error){setError(error instanceof Error?error.message:"Değişiklik kaydedilemedi.");}
    finally{locked.current=false;setSaving(false);}
  }
  return <dialog ref={dialog} className="stage-dialog" aria-labelledby="stage-dialog-title" onCancel={event=>{event.preventDefault();if(!saving)onCancel();}}>
    <form onSubmit={submit}><p className="eyebrow">BAŞVURU SÜRECİ</p><h2 id="stage-dialog-title">Aşama değişikliğini kaydedin</h2><p className="stage-dialog-candidate">{candidate.full_name}</p><p className="stage-dialog-route">{target?<>{stageLabel(candidate.stage)} <span aria-hidden>→</span> {stageLabel(target)}</>:<>Güncel aşama: {stageLabel(candidate.stage)}</>}</p>
      {chooseStage&&<><label htmlFor="stage-target">Yeni aşama</label><select id="stage-target" required autoFocus value={target} disabled={saving} onChange={event=>{setTarget(event.target.value);requestId.current=null;setError("");}}><option value="">Aşama seçin</option>{STAGES.filter(item=>item.id!=="geri_cekildi"&&item.id!==candidate.stage).map(item=><option key={item.id} value={item.id}>{item.label}</option>)}</select></>}
      <label htmlFor="stage-reason">Değişiklik gerekçesi</label><textarea id="stage-reason" autoFocus={!chooseStage} value={reason} disabled={saving} minLength={10} maxLength={2000} required rows={4} onChange={e=>{setReason(e.target.value);requestId.current=null;setError("");}} placeholder="Bu aşamaya geçişi destekleyen, işle ilgili gerekçenizi yazın…" />
      <p className="stage-dialog-help">İşlemi yapan kişi, tarih ve gerekçe süreç geçmişine kaydedilir.</p>
      {error && <div role="alert" className="review-error"><p>{error}</p><button type="button" onClick={()=>window.location.reload()} className="underline">Güncel durumu yüklemek için sayfayı yenile</button></div>}
      <div className="stage-dialog-actions"><button type="button" disabled={saving} onClick={onCancel}>Vazgeç</button><button type="submit" disabled={saving} className="portal-button small">{saving?"Kaydediliyor…":"Değişikliği kaydet"}</button></div>
    </form>
  </dialog>;
}
