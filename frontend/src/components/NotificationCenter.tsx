"use client";
import {parseDate} from "@/lib/dates";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {useEffect,useRef,useState,type MouseEvent} from "react";
import {api,ApiError} from "@/lib/api";
import type {NotificationKind,NotificationPage,InboxNotification} from "@/lib/types";
import {PositionIcon} from "./PositionIcon";
import "./notifications.css";
import {publishNotificationSummary} from "./NotificationBadge";

const labels:Record<NotificationKind,string>={message:"Mesaj",stage:"Başvuru aşaması",interview:"Mülakat",withdrawal:"Geri çekme",assessment:"Değerlendirme"};
function date(value:string){return new Intl.DateTimeFormat("tr-TR",{dateStyle:"long",timeStyle:"short",timeZone:"Europe/Istanbul"}).format(parseDate(value));}

export function NotificationCenter({audience}:{audience:"candidate"|"recruiter"}){
 const router=useRouter();const [view,setView]=useState<"all"|"unread">("all");const [kind,setKind]=useState<NotificationKind|"all">("all");const [page,setPage]=useState<NotificationPage|null>(null);const [error,setError]=useState("");const [notice,setNotice]=useState("");const [loading,setLoading]=useState(true);const [moreError,setMoreError]=useState("");const [busy,setBusy]=useState<number|"all"|null>(null);const [retry,setRetry]=useState(0);const lock=useRef(false);
 const list=useRef<HTMLOListElement>(null);const arrivalSpace=useRef<HTMLDivElement>(null);const arrival=useRef(true);const interrupted=useRef(false);const pendingFocus=useRef<number|null>(null);
 useEffect(()=>{
  // Only the initial arrival moves the page. A user interaction cancels the jump,
  // including when the first response or an older notification page is delayed.
  const stop=()=>{interrupted.current=true;pendingFocus.current=null;};
  const events=["wheel","touchstart","pointerdown","keydown"] as const;
  events.forEach(event=>window.addEventListener(event,stop,{passive:true}));
  return()=>events.forEach(event=>window.removeEventListener(event,stop));
 },[]);
 useEffect(()=>{
  let active=true;
  async function load(){
   let result=await api.notifications(view,kind);
   const seek=arrival.current&&!interrupted.current&&!window.location.hash;
   const cursors=new Set<number>();
   // Preserve the existing newest-first history and filters. An unread record
   // may be behind already-read pages, so load only as far as the first one.
   while(active&&seek&&!interrupted.current&&result.unread_count>0&&!result.items.some(item=>!item.read_at)&&result.next_cursor&&!cursors.has(result.next_cursor)){
    const cursor=result.next_cursor;cursors.add(cursor);
    try{
     const older=await api.notifications(view,kind,cursor,50);
     const ids=new Set(result.items.map(item=>item.id));
     result={...older,latest_id:result.latest_id,items:[...result.items,...older.items.filter(item=>!ids.has(item.id))]};
    }catch(e){
     if(e instanceof ApiError&&e.status===401)throw e;
     // Keep the loaded history and its cursor so a normal pagination retry works.
     if(active)setMoreError("Daha eski bildirimler alınamadı. Liste sonundan yeniden yükleyebilirsiniz.");
     break;
    }
   }
   if(!active)return;
   if(arrival.current){
    arrival.current=false;
    if(seek&&!interrupted.current)pendingFocus.current=result.items.find(item=>!item.read_at)?.id??null;
   }
   setPage(result);setError("");publishNotificationSummary(result);
  }
  load().catch((e:Error)=>{if(!active)return;if(e instanceof ApiError&&e.status===401)router.replace("/giris");else setError(e.message);}).finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;};
 },[view,kind,retry,router]);
 useEffect(()=>{
  if(loading||pendingFocus.current===null)return;
  let frame=requestAnimationFrame(()=>{
   // Let the router's normal top-of-page reset complete before aligning the card.
   frame=requestAnimationFrame(()=>{
    if(interrupted.current||pendingFocus.current===null)return;
    const target=list.current?.querySelector<HTMLElement>(`[data-notification-id="${pendingFocus.current}"]`);
    if(!target)return;
    pendingFocus.current=null;
    const box=target.getBoundingClientRect();
    const pinnedBottom=Math.max(0,...Array.from(document.querySelectorAll<HTMLElement>(".candidate-header,.recruiter-header")).filter(header=>["fixed","sticky"].includes(getComputedStyle(header).position)).map(header=>{const style=getComputedStyle(header);return style.position==="sticky"?Math.max(0,parseFloat(style.top)||0)+header.getBoundingClientRect().height:header.getBoundingClientRect().bottom;}));
    // Center the unread card; a card taller than the viewport starts below the menu.
    const top=Math.max(0,window.scrollY+box.top-Math.max(pinnedBottom+24,(window.innerHeight-box.height)/2));
    // A short inbox needs room below its final card to allow centered scrolling.
    for(let attempt=0;arrivalSpace.current&&attempt<3;attempt++){
     const maximum=(document.scrollingElement??document.documentElement).scrollHeight-window.innerHeight;
     if(top<=maximum)break;
     arrivalSpace.current.style.height=`${Math.ceil(arrivalSpace.current.getBoundingClientRect().height+top-maximum)}px`;
    }
    window.scrollTo({top,left:0,behavior:"instant"});target.focus({preventScroll:true});
   });
  });
  return()=>cancelAnimationFrame(frame);
 },[page,loading]);
 useEffect(()=>{const refresh=()=>{if(!lock.current&&document.visibilityState==="visible"){setLoading(true);setRetry(value=>value+1);}};const timer=setInterval(refresh,30000);window.addEventListener("focus",refresh);return()=>{clearInterval(timer);window.removeEventListener("focus",refresh);};},[]);
 function refresh(){if(lock.current||loading)return;setLoading(true);setError("");setMoreError("");setNotice("");setRetry(value=>value+1);}
 async function more(){if(!page?.next_cursor||lock.current||loading)return;lock.current=true;setLoading(true);setMoreError("");try{const result=await api.notifications(view,kind,page.next_cursor);setPage({...result,latest_id:page.latest_id,items:[...page.items,...result.items]});publishNotificationSummary(result);}catch(e){setMoreError(e instanceof Error?e.message:"Bildirimler yüklenemedi.");}finally{lock.current=false;setLoading(false);}}
 async function mark(item:InboxNotification,open=false){if(lock.current)return;lock.current=true;setBusy(item.id);setError("");setNotice("");try{const result=await api.readNotification(item.id);setPage(current=>current?{...current,unread_count:result.unread_count,matching_unread_count:kind==="all"?result.unread_count:result.unread_by_kind?.[kind],items:current.items.map(row=>row.id===item.id?{...row,read_at:result.read_at}:row).filter(row=>view!=="unread"||!row.read_at)}:current);publishNotificationSummary(result);if(open)router.push(item.href,{scroll:false});else setNotice("Bildirim okundu olarak işaretlendi.");}catch(e){setError(e instanceof Error?e.message:"Okunma bilgisi kaydedilemedi.");}finally{lock.current=false;setBusy(null);}}
 async function allRead(){if(!page?.latest_id||lock.current)return;lock.current=true;setBusy("all");setError("");setNotice("");const cutoff=page.latest_id;try{const result=await api.readAllNotifications(cutoff);setPage(current=>current?{...current,unread_count:result.unread_count,matching_unread_count:kind==="all"?result.unread_count:result.unread_by_kind?.[kind],items:current.items.map(row=>row.id<=cutoff&&!row.read_at?{...row,read_at:result.read_at}:row).filter(row=>view!=="unread"||!row.read_at)}:current);publishNotificationSummary(result);setNotice("Bu ana kadarki bildirimler okundu olarak işaretlendi. Daha sonra gelen bildirimler okunmamış kalır.");}catch(e){setError(e instanceof Error?e.message:"Bildirimler güncellenemedi.");}finally{lock.current=false;setBusy(null);}}
 function open(event:MouseEvent<HTMLAnchorElement>,item:InboxNotification){if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;event.preventDefault();if(busy===null&&!loading){if(item.read_at)router.push(item.href,{scroll:false});else void mark(item,true);}}
 return <div className="notification-center"><Link href={audience==="candidate"?"/aday/ozet":"/ik"} className="flow-back">{audience==="candidate"?"← Özetime dön":"← İK panosuna dön"}</Link><header className="notification-heading"><div><p className="eyebrow">GÜNCEL GELİŞMELER</p><h1>Bildirim merkezi</h1><p>{audience==="candidate"?"Yeni mesajları, başvuru aşamalarını ve görüşme güncellemelerini takip edin.":"Aday mesajlarını, mülakat güncellemelerini ve başvuru sürecindeki sonuçları takip edin."}</p></div><div className="notification-unread-summary"><strong>{page?page.items.filter(item=>!item.read_at).length:"—"}</strong><span>gösterilen listede okunmamış bildirim</span></div></header><div className="notification-toolbar"><div><label htmlFor="notification-view">Okunma durumu</label><select id="notification-view" value={view} disabled={busy!==null||loading} onChange={e=>{setView(e.target.value as typeof view);setLoading(true);setMoreError("");setPage(null);setError("");setNotice("");}}><option value="all">Tüm bildirimler</option><option value="unread">Okunmamış bildirimler</option></select></div><div><label htmlFor="notification-kind">Bildirim türü</label><select id="notification-kind" value={kind} disabled={busy!==null||loading} onChange={e=>{setKind(e.target.value as typeof kind);setLoading(true);setMoreError("");setPage(null);setError("");setNotice("");}}><option value="all">Tüm türler</option>{Object.entries(labels).filter(([key])=>(audience==="candidate"?["message","stage","interview"]:["message","interview","withdrawal","assessment"]).includes(key)).map(([key,value])=><option key={key} value={key}>{value}</option>)}</select></div><button type="button" disabled={busy!==null||loading} onClick={refresh}>Listeyi yenile</button><button type="button" disabled={busy!==null||loading||!page?.unread_count} onClick={()=>void allRead()}>{busy==="all"?"Güncelleniyor…":"Tüm bildirimleri okundu olarak işaretle"}</button></div><details className="notification-guide"><summary>Bildirimlerin okunma durumu hakkında</summary><p className="notification-help">Toplu işaretleme tüm bildirim türlerini kapsar. Bildirimi okumak, konuşmadaki mesajın okunma durumunu değiştirmez.</p></details>{error&&<div role="alert" className="candidate-message"><p>{error}</p><button type="button" disabled={busy!==null||loading} onClick={refresh}>Yeniden dene</button></div>}{notice&&<p role="status" className="review-success">{notice}</p>}{!page&&!error&&<p role="status" className="portfolio-empty">Bildirimler yükleniyor…</p>}{loading&&page&&<p role="status" className="workspace-update-status">Bildirim listesi güncelleniyor…</p>}{page?.items.length===0&&<div className="candidate-empty"><h2>Bu görünümde bildirim bulunmuyor.</h2><p>Yeni güncellemeleri görmek için listeyi yenileyebilir veya farklı bir filtre seçebilirsiniz.</p>{(view!=="all"||kind!=="all")&&<button type="button" className="review-more" disabled={loading||busy!==null} onClick={()=>{setView("all");setKind("all");setLoading(true);setPage(null);setError("");setMoreError("");}}>Tüm bildirimleri göster</button>}</div>}{page&&<p className="notification-result-count" role="status">{page.items.length} bildirim gösteriliyor · Hesap genelinde {page.unread_count} okunmamış{kind!=="all"&&page.matching_unread_count!==undefined?` · Bu türde ${page.matching_unread_count} okunmamış`:""} · En yeni bildirim önce</p>}<ol ref={list} className="notification-list" aria-label="Bildirimler" aria-busy={loading}>{page?.items.map(item=><li key={item.id}><article aria-label={item.title} data-read={!!item.read_at} data-notification-id={item.id} tabIndex={-1}><div className="notification-type-icon" aria-hidden="true"><PositionIcon kind={item.kind==="interview"?"clock":item.kind==="stage"||item.kind==="withdrawal"?"role":"document"}/></div><div className="notification-content"><header><span className="notification-kind">{labels[item.kind]}</span><time dateTime={item.created_at}>{date(item.created_at)} · Türkiye saati</time></header><h2>{item.title}</h2><p>{item.body}</p><footer><span className="notification-read-state" data-unread={!item.read_at}>{item.read_at?"Okundu":"Okunmadı"}</span><Link scroll={false} className="notification-open-record" href={item.href} onClick={event=>open(event,item)} aria-disabled={busy!==null||loading}>İlgili kaydı aç ↗</Link>{!item.read_at&&<button type="button" disabled={busy!==null||loading} onClick={()=>void mark(item)}>{busy===item.id?"Kaydediliyor…":"Okundu olarak işaretle"}</button>}</footer></div></article></li>)}</ol>{moreError&&<div role="alert" className="candidate-message"><p>{moreError}</p><button type="button" disabled={loading||busy!==null} onClick={()=>void more()}>Eski bildirimleri yeniden yükle</button></div>}{page?.next_cursor&&<button className="review-more" type="button" disabled={busy!==null||loading} onClick={()=>void more()}>{loading?"Yükleniyor…":"Daha eski bildirimleri yükle"}</button>}<div ref={arrivalSpace} aria-hidden="true"/></div>;
}
