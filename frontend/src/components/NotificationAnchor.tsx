"use client";
import {useEffect} from "react";
export function NotificationAnchor(){
 useEffect(()=>{const id=window.location.hash.slice(1);if(!["mesajlar","mulakatlar","basvuru-durumu","geri-cekme","degerlendirme"].includes(id))return;const timer=requestAnimationFrame(()=>document.getElementById(id)?.scrollIntoView({block:"start"}));return()=>cancelAnimationFrame(timer);},[]);
 return null;
}
