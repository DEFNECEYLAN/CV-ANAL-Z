"use client";
import Link from "next/link";
import {usePathname} from "next/navigation";
import {useEffect,useState} from "react";
import {api} from "@/lib/api";

export const NOTIFICATION_UPDATED="cvdojo:notification-updated";
export function NotificationBadge({href}:{href:string}){
 const pathname=usePathname();const [count,setCount]=useState<number|null>(null);const [error,setError]=useState(false);
 useEffect(()=>{let active=true;const refresh=()=>{if(document.visibilityState!=="visible")return;void api.notificationSummary().then(data=>{if(active){setCount(data.unread_count);setError(false);}}).catch(()=>{if(active){setCount(null);setError(true);}});};refresh();const timer=setInterval(refresh,30000);window.addEventListener("focus",refresh);window.addEventListener(NOTIFICATION_UPDATED,refresh);return()=>{active=false;clearInterval(timer);window.removeEventListener("focus",refresh);window.removeEventListener(NOTIFICATION_UPDATED,refresh);};},[]);
 return <Link className="notification-badge" href={href} aria-current={pathname===href?"page":undefined} title={error?"Bildirim sayısı alınamadı. Bildirim merkezinden yeniden deneyebilirsiniz.":undefined}><span>Bildirimler</span>{count!==null&&count>0&&<span className="notification-count" aria-label={`${count} okunmamış bildirim`}>{count>99?"99+":count}</span>}{error&&<span aria-label="Bildirim sayısı alınamadı">—</span>}</Link>;
}
