"use client";
import {useCallback,useEffect,useRef} from "react";
import {OPEN_PRIVACY_NOTICE,PRIVACY_NOTICE_KEY,PRIVACY_NOTICE_ACCEPTED} from "@/lib/privacy-notice";

export function PrivacyNotice({controllerName,contactEmail}:{controllerName?:string;contactEmail?:string}){
 const dialog=useRef<HTMLDialogElement>(null);const previousOverflow=useRef("");
 const open=useCallback(()=>{if(dialog.current&&!dialog.current.open){previousOverflow.current=document.documentElement.style.overflow;dialog.current.showModal();document.documentElement.style.overflow="hidden";dialog.current.querySelector<HTMLElement>("#privacy-title")?.focus({preventScroll:true});dialog.current.scrollTop=0;const content=dialog.current.querySelector(".privacy-dialog-content");if(content)content.scrollTop=0;}},[]);
 function restore(){if(!dialog.current?.open)document.documentElement.style.overflow=previousOverflow.current;}
 useEffect(()=>{const element=dialog.current;let accepted=false;try{accepted=localStorage.getItem(PRIVACY_NOTICE_KEY)===PRIVACY_NOTICE_ACCEPTED;}catch{/* Storage restrictions do not prevent using the site. */}if(!accepted)open();window.addEventListener(OPEN_PRIVACY_NOTICE,open);return()=>{window.removeEventListener(OPEN_PRIVACY_NOTICE,open);if(element?.open){element.close();document.documentElement.style.overflow=previousOverflow.current;}};},[open]);
 function close(){dialog.current?.close();restore();}
 function accept(){try{localStorage.setItem(PRIVACY_NOTICE_KEY,PRIVACY_NOTICE_ACCEPTED);}catch{/* A later visit may display the notice again. */}close();}
 return <dialog ref={dialog} className="privacy-dialog" aria-labelledby="privacy-title" aria-describedby="privacy-intro" onClose={restore} onCancel={event=>{event.preventDefault();close();}}><header><p className="eyebrow">KİŞİSEL VERİLERİN KORUNMASI</p><h2 id="privacy-title" tabIndex={-1}>KVKK bilgilendirmesi</h2><p id="privacy-intro">CvDoJo’yu kullanırken hesap ve başvuru bilgilerinizin nasıl kullanıldığını inceleyin.</p></header><div className="privacy-dialog-content">
 {controllerName&&<section><h3>Veri sorumlusu</h3><p>{controllerName}{contactEmail&&<> · <a href={`mailto:${contactEmail}`}>{contactEmail}</a></>}</p></section>}
 <section><h3>Hangi bilgiler kullanılır?</h3><p>Hesap adı ve e-posta adresiniz; sizin eklediğiniz CV, profil, başvuru ve görüşme bilgileri, hesap ve işe hazırlık süreçlerinde kullanılır. Doğum tarihi ve telefon bilgisi eklemek isteğe bağlıdır.</p></section>
 <section><h3>İşleme amacı ve paylaşım</h3><p>Bilgileriniz oturum açma, CV–ilan eşleşmesi, başvuru takibi ve görüşme yönetimi için işlenir. Başvuru gönderdiğinizde ilgili başvuru bilgileri yetkili İK kullanıcılarına açılır. Mesleki profilinizin İK ile paylaşımını profil ayarlarından yönetebilirsiniz. CV puanı otomatik işe alım kararı değildir.</p></section>
 <section><h3>Verileriniz üzerindeki haklarınız</h3><p>6698 sayılı Kanun kapsamında kişisel verileriniz hakkında bilgi isteme, düzeltilmesini veya koşulları oluştuğunda silinmesini talep etme haklarınız bulunur.{contactEmail&&<> Başvurularınız için <a href={`mailto:${contactEmail}`}>{contactEmail}</a> adresini kullanabilirsiniz.</>}</p></section>
 <p className="privacy-ack-help">Aşağıdaki kabul, bu bilgilendirmeyi okuduğunuza ilişkindir. Belirli bir veri işleme faaliyeti için ayrıca açık rıza istenmesi gereken durumların yerine geçmez.</p>
 </div><div className="privacy-dialog-actions"><button type="button" className="privacy-accept" onClick={accept}>Okudum, kabul ediyorum</button><button type="button" onClick={close}>Şimdi değil</button></div></dialog>;
}
