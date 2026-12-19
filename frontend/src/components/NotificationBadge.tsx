"use client";
import Link from "next/link";
import {usePathname} from "next/navigation";
import {useEffect,useState} from "react";
import {api} from "@/lib/api";
import type {NotificationSummary} from "@/lib/types";

export const NOTIFICATION_UPDATED="cvdojo:notification-updated";
export function publishNotificationSummary(summary:NotificationSummary){window.dispatchEvent(new CustomEvent(NOTIFICATION_UPDATED,{detail:summary}));}
export function NotificationBadge({href}:{href:string}){
 const pathname=usePathname();const [count,setCount]=useState<number|null>(null);const [error,setError]=useState(false);
 useEffect(()=>{let active=true;let generation=0;const refresh=()=>{if(document.visibilityState!=="visible"||pathname===href)return;const request=++generation;void api.notificationSummary().then(data=>{if(active&&request===generation){setCount(data.unread_count);setError(false);}}).catch(()=>{if(active&&request===generation){setCount(null);setError(true);}});};const update=(event:Event)=>{const summary=(event as CustomEvent<NotificationSummary>).detail;if(summary&&Number.isInteger(summary.unread_count)&&summary.unread_count>=0){generation++;setCount(summary.unread_count);setError(false);}else refresh();};refresh();const timer=setInterval(refresh,30000);window.addEventListener("focus",refresh);window.addEventListener(NOTIFICATION_UPDATED,update);return()=>{active=false;clearInterval(timer);window.removeEventListener("focus",refresh);window.removeEventListener(NOTIFICATION_UPDATED,update);};},[href,pathname]);
 return <Link className="notification-badge" aria-label="Bildirimler" href={href} aria-current={pathname===href?"page":undefined} title={error?"Bildirim sayısı alınamadı. Bildirim merkezinden yeniden deneyebilirsiniz.":count===null?"Bildirimler":`Hesap genelinde ${count} okunmamış bildirim`}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg><span className="sr-only">Bildirimler</span>{count!==null&&count>0&&<span className="notification-count" aria-label={`${count} okunmamış bildirim`}>{count>99?"99+":count}</span>}{error&&<span aria-label="Bildirim sayısı alınamadı">—</span>}</Link>;
}
