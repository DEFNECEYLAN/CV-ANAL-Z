"use client";
import {useEffect} from "react";
export function NotificationAnchor(){
 useEffect(()=>{
  let frame=0;let timer:ReturnType<typeof setTimeout>|undefined;
  let observer:MutationObserver|undefined;
  let resize:ResizeObserver|undefined;
  const interactions=["wheel","touchstart","pointerdown","keydown"] as const;
  function stop(){
   cancelAnimationFrame(frame);clearTimeout(timer);observer?.disconnect();resize?.disconnect();
   interactions.forEach(event=>window.removeEventListener(event,stop));
  }
  function reveal(){
   stop();
   const id=window.location.hash.slice(1);
   if(!["mesajlar","mulakatlar","basvuru-durumu","geri-cekme","degerlendirme","degerlendirmeler","kayitli-analiz"].includes(id))return;
   function align(){
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(()=>{
     const target=document.getElementById(id);let parent=target?.parentElement;
     while(parent){if(parent instanceof HTMLDetailsElement&&!parent.open)parent.open=true;parent=parent.parentElement;}
     target?.scrollIntoView({block:"start",behavior:"instant"});
    });
   }
   // Async messages/interviews can change the height above the requested section.
   // Stop correcting as soon as the user interacts; never pull them back while reading.
   const root=document.getElementById("workspace-main")??document.body;
   observer=new MutationObserver(align);observer.observe(root,{childList:true,subtree:true});
   resize=new ResizeObserver(align);resize.observe(root);
   interactions.forEach(event=>window.addEventListener(event,stop,{passive:true}));
   timer=setTimeout(stop,5000);align();
  }
  reveal();window.addEventListener("hashchange",reveal);
  return()=>{stop();window.removeEventListener("hashchange",reveal);};
 },[]);
 return null;
}
