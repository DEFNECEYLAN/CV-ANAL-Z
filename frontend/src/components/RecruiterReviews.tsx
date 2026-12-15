"use client";
import {formatDateTime} from "@/lib/dates";
import "./business-features.css";

import {useEffect, useRef, useState, type FormEvent} from "react";
import {api} from "@/lib/api";
import type {RecruiterReview, ReviewDecision} from "@/lib/types";

const decisions: {value:ReviewDecision; label:string}[] = [
  {value:"undecided",label:"Karar verilmedi"}, {value:"advance",label:"İlerletme önerisi"},
  {value:"hold",label:"Ek değerlendirme gerekli"}, {value:"reject",label:"Olumsuz değerlendirme"},
];
const criteria=[{key:"technical",label:"Teknik bilgi"},{key:"communication",label:"İletişim"},{key:"problem_solving",label:"Problem çözme"}] as const;
const emptyRatings={technical:{score:"",evidence:""},communication:{score:"",evidence:""},problem_solving:{score:"",evidence:""}};
const initial = {note:"",strengths:"",verification:"",decision:"undecided" as ReviewDecision,rationale:""};
const date = (value:string) => formatDateTime(value);

export function RecruiterReviews({applicationId,onSaved}:{applicationId:number;onSaved?:()=>void}) {
  const [form,setForm]=useState(initial);
  const [ratings,setRatings]=useState(emptyRatings);
  const [items,setItems]=useState<RecruiterReview[]>([]);
  const [cursor,setCursor]=useState<number|null>(null);
  const [loading,setLoading]=useState(true);
  const [loadingMore,setLoadingMore]=useState(false);
  const [saving,setSaving]=useState(false);
  const [listError,setListError]=useState("");
  const [saveError,setSaveError]=useState("");
  const [message,setMessage]=useState("");
  const [reload,setReload]=useState(0);
  const requestId=useRef<string|null>(null);
  const lock=useRef(false);
  useEffect(()=>{
    let active=true;
    api.reviews(applicationId).then(result=>{if(active){setItems(result.items);setCursor(result.next_cursor);setListError("");}}).catch((error:Error)=>{if(active)setListError(error.message);}).finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[applicationId,reload]);
  function update<K extends keyof typeof initial>(key:K,value:(typeof initial)[K]) {
    setForm(current=>({...current,[key]:value}));requestId.current=null;setMessage("");setSaveError("");
  }
  async function save(event:FormEvent) {
    event.preventDefault();if(lock.current)return;
    if(form.note.trim().length<10){setSaveError("Görüşme notu en az 10 karakter olmalı.");return;}
    if(form.decision!=="undecided" && form.rationale.trim().length<10){setSaveError("Kararınızı en az 10 karakterlik bir gerekçeyle açıklayın.");return;}
    lock.current=true;setSaving(true);setSaveError("");setMessage("");
    requestId.current ??= crypto.randomUUID();
    try {
      const values=Object.fromEntries(criteria.filter(item=>ratings[item.key].score!=="").map(item=>[item.key,{score:Number(ratings[item.key].score),evidence:ratings[item.key].evidence}]));
      const record=await api.addReview(applicationId,{...form,ratings:values,request_id:requestId.current});
      setItems(current=>[record,...current.filter(item=>item.id!==record.id)]);
      setForm(initial);setRatings(emptyRatings);requestId.current=null;setMessage("Görüşme kaydı kaydedildi.");onSaved?.();
    } catch(error){setSaveError(error instanceof Error?error.message:"Kayıt tamamlanamadı. Notunuz formda korunuyor.");}
    finally {lock.current=false;setSaving(false);}
  }
  async function more() {
    if(cursor===null || loadingMore)return;
    setLoadingMore(true);setListError("");
    try {const result=await api.reviews(applicationId,cursor);setItems(current=>[...current,...result.items.filter(item=>!current.some(existing=>existing.id===item.id))]);setCursor(result.next_cursor);}
    catch(error){setListError(error instanceof Error?error.message:"Geçmiş yüklenemedi.");}
    finally {setLoadingMore(false);}
  }
  return <section className="review-panel" aria-label="İK görüşme ve karar kayıtları">
    <header className="review-panel-heading"><p className="eyebrow">İNSAN KAYNAKLARI · DEĞERLENDİRME GEÇMİŞİ</p><h2>Görüşme notları ve karar gerekçeleri</h2><p>İşe ilişkin gözlemlerinizi somut örneklerle kaydedin. Bu kayıtlar yalnızca İK kullanıcılarına açıktır. Başvuru aşamasını üstteki aşama alanından ayrıca yönetebilirsiniz.</p></header>
    <div className="review-workspace">
      <form onSubmit={save} className="review-form" aria-label="Yeni görüşme kaydı">
        <h3>Yeni değerlendirme</h3>
        <fieldset disabled={saving}><legend className="sr-only">Görüşme bilgileri</legend>
          <label htmlFor="review-note">Görüşme notu <span>Zorunlu</span></label><textarea id="review-note" value={form.note} onChange={e=>update("note",e.target.value)} minLength={10} maxLength={6000} rows={4} required placeholder="Görüşmede ele alınan konular, adayın örnekleri ve gözlemleriniz…" /><p className="review-field-help">En az 10 karakter · {form.note.length}/6000</p>
          <label htmlFor="review-decision">Değerlendirme kararı</label><select id="review-decision" value={form.decision} onChange={e=>update("decision",e.target.value as ReviewDecision)}>{decisions.map(item=><option key={item.value} value={item.value}>{item.label}</option>)}</select>
          <label htmlFor="review-rationale">Karar gerekçesi <span>{form.decision!=="undecided" ? "Zorunlu" : "İsteğe bağlı"}</span></label><textarea id="review-rationale" value={form.rationale} onChange={e=>update("rationale",e.target.value)} minLength={form.decision!=="undecided" ? 10 : undefined} maxLength={3000} rows={3} required={form.decision!=="undecided"} placeholder="Kararı destekleyen, pozisyon gereksinimleriyle ilgili gerekçeler…" />
          <details className="flow-secondary"><summary>Yetkinlik puanları ve ek notlar (isteğe bağlı)</summary>
          <p className="review-field-help">Ölçütleri 1–5 arasında, işe ilişkin somut bir gözlemle değerlendirin. Gözlemlemediğiniz ölçütü boş bırakın. Ölçüt puanları CV puanını veya başvuru aşamasını değiştirmez.</p>{criteria.map(item=><section key={item.key} className="rubric-field" aria-label={item.label}><h4>{item.label}</h4><label htmlFor={`rating-${item.key}`}>Ölçüt puanı</label><select id={`rating-${item.key}`} value={ratings[item.key].score} onChange={e=>{setRatings(old=>({...old,[item.key]:{...old[item.key],score:e.target.value}}));requestId.current=null;}}><option value="">Değerlendirilmedi</option>{[1,2,3,4,5].map(score=><option key={score} value={score}>{score} / 5</option>)}</select>{ratings[item.key].score&&<><label htmlFor={`evidence-${item.key}`}>Somut gözlem ve dayanak</label><textarea id={`evidence-${item.key}`} rows={2} minLength={10} maxLength={1500} required value={ratings[item.key].evidence} onChange={e=>{setRatings(old=>({...old,[item.key]:{...old[item.key],evidence:e.target.value}}));requestId.current=null;}}/></>}</section>)}
          <label htmlFor="review-strengths">Güçlü yönler <span>İsteğe bağlı</span></label><textarea id="review-strengths" value={form.strengths} onChange={e=>update("strengths",e.target.value)} maxLength={2000} rows={2} placeholder="Somut bir proje, yaklaşım veya doğrulanan yetkinlik…" />
          <label htmlFor="review-verification">Doğrulanacak konular <span>İsteğe bağlı</span></label><textarea id="review-verification" value={form.verification} onChange={e=>update("verification",e.target.value)} maxLength={2000} rows={2} placeholder="Ek örnek, teknik değerlendirme veya görüşme gerektiren konular…" />
          </details>
          <p className="review-field-help">Kimlik, sağlık veya özel hayatla ilgili gereksiz kişisel bilgiler eklemeyin.</p>
          <button type="submit" className="portal-button small">{saving?"Kaydediliyor…":"Görüşme kaydını kaydet"}<span aria-hidden>↗</span></button>
        </fieldset>
        {saveError && <p role="alert" className="review-error">{saveError}</p>}
        <p role="status" className="review-success">{message}</p>
      </form>
      <div className="review-history" aria-label="Görüşme kayıt geçmişi">
        <h3>Kayıt geçmişi</h3><p className="review-history-help">En yeni kayıt üstte gösterilir. Önceki kayıtlar korunur; düzeltme veya güncelleme için yeni değerlendirme ekleyin.</p>
        {loading && <p role="status" className="review-empty">Kayıtlar yükleniyor…</p>}
        {!loading && !listError && items.length===0 && <p className="review-empty">Bu başvuru için henüz görüşme kaydı yok. İlk değerlendirmenizi soldaki formdan ekleyebilirsiniz.</p>}
        <ol>{items.map((item,index)=><li key={item.id}><details open={index===0} className="review-entry"><summary><span className="review-entry-top"><strong>{item.author_name}</strong><span className="review-decision" data-decision={item.decision}>{decisions.find(d=>d.value===item.decision)?.label}</span></span><time dateTime={item.created_at}>{date(item.created_at)} · Türkiye saati</time></summary><div className="review-entry-content">{criteria.map(criterion=>{const rating=item.ratings?.[criterion.key];return rating?<div className="rubric-result" key={criterion.key}><strong>{criterion.label} · {rating.score} / 5</strong><p>{rating.evidence}</p></div>:null;})}<h4>Görüşme notu</h4><p>{item.note}</p>{item.strengths && <><h4>Güçlü yönler</h4><p>{item.strengths}</p></>}{item.verification && <><h4>Doğrulanacak konular</h4><p>{item.verification}</p></>}{item.rationale && <><h4>Karar gerekçesi</h4><p>{item.rationale}</p></>}</div></details></li>)}</ol>
        {listError && <div role="alert" className="review-error"><p>{listError}</p><button type="button" className="underline" onClick={()=>cursor===null?setReload(current=>current+1):void more()}>Yeniden dene</button></div>}
        {cursor!==null && <button type="button" disabled={loadingMore} className="review-more" onClick={()=>void more()}>{loadingMore?"Yükleniyor…":"Önceki kayıtları göster"}</button>}
      </div>
    </div>
  </section>;
}
