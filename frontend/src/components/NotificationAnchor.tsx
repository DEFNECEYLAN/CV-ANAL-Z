"use client";
import {useEffect} from "react";
export function NotificationAnchor(){
 useEffect(()=>{let frame=0;function reveal(){const id=window.location.hash.slice(1);if(!["mesajlar","mulakatlar","basvuru-durumu","geri-cekme","degerlendirme","degerlendirmeler"].includes(id))return;const target=document.getElementById(id);let parent=target?.parentElement;while(parent){if(parent instanceof HTMLDetailsElement)parent.open=true;parent=parent.parentElement;}frame=requestAnimationFrame(()=>target?.scrollIntoView({block:"start"}));}reveal();window.addEventListener("hashchange",reveal);return()=>{cancelAnimationFrame(frame);window.removeEventListener("hashchange",reveal);};},[]);
 return null;
}
