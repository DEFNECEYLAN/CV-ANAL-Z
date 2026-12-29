"use client";
import {useEffect} from "react";
export function NotificationAnchor(){
 useEffect(()=>{
  const sections=new Set(["mesajlar","mulakatlar","basvuru-durumu","geri-cekme","degerlendirme","degerlendirmeler","kayitli-analiz"]);
  let frame=0;let timer:ReturnType<typeof setTimeout>|undefined;
  let observer:MutationObserver|undefined;
  let resize:ResizeObserver|undefined;
  let active=false;let space:HTMLDivElement|undefined;
  const addedTabIndexes=new Set<HTMLElement>();
  const interactions=["wheel","touchstart","pointerdown","keydown"] as const;
  function stop(){
   active=false;
   cancelAnimationFrame(frame);clearTimeout(timer);observer?.disconnect();resize?.disconnect();
   window.removeEventListener("resize",align);
   interactions.forEach(event=>window.removeEventListener(event,stop));
  }
  function removeSpace(){
   space?.remove();space=undefined;
   addedTabIndexes.forEach(element=>{if(element.getAttribute("tabindex")==="-1")element.removeAttribute("tabindex");});
   addedTabIndexes.clear();
  }
  let destination="";let focused:HTMLElement|null=null;
  function align(){
   cancelAnimationFrame(frame);
   frame=requestAnimationFrame(()=>{
    if(!active||!space)return;
    const target=document.getElementById(destination);
    if(!target)return;
    let parent:HTMLElement|null=target;
    while(parent){if(parent instanceof HTMLDetailsElement&&!parent.open)parent.open=true;parent=parent.parentElement;}
    // A recruiter panel can still be hidden while its hash selects the tab.
    if(!target.getClientRects().length)return;
    const heading=Array.from(target.querySelectorAll<HTMLElement>("h1,h2,h3,summary")).find(element=>element.getClientRects().length>0)??target;
    let headerBottom=0;
    document.querySelectorAll<HTMLElement>(".candidate-header,.recruiter-header").forEach(header=>{
     const style=getComputedStyle(header),box=header.getBoundingClientRect();
     if(!header.getClientRects().length)return;
     if(style.position==="fixed")headerBottom=Math.max(headerBottom,box.bottom);
     else if(style.position==="sticky"&&style.top!=="auto")headerBottom=Math.max(headerBottom,Math.max(0,parseFloat(style.top)||0)+box.height);
    });
    // Keep headings visible below a pinned workspace menu, including after resize.
    const top=Math.max(0,heading.getBoundingClientRect().top+window.scrollY-headerBottom-24);
    // Without enough content below a short final section, browsers clamp the
    // scroll offset and leave its heading in the middle of the viewport.
    let height=space.getBoundingClientRect().height;
    for(let attempt=0;attempt<3;attempt++){
     const maximum=(document.scrollingElement??document.documentElement).scrollHeight-window.innerHeight;
     const next=Math.max(0,Math.min(window.innerHeight,Math.ceil(height+top-maximum)));
     if(Math.abs(next-height)<1)break;
     space.style.height=`${next}px`;height=next;
    }
    if(Math.abs(window.scrollY-top)>1)window.scrollTo({top,left:0,behavior:"instant"});
    if(focused!==heading){
     if(heading.tabIndex<0&&!heading.hasAttribute("tabindex")){heading.tabIndex=-1;addedTabIndexes.add(heading);}
     heading.focus({preventScroll:true});focused=heading;
    }
   });
  }
  function reveal(){
   stop();removeSpace();focused=null;
   destination=window.location.hash.slice(1);
   if(!sections.has(destination))return;
   active=true;
   // Async messages/interviews can change the height above the requested section.
   // Stop correcting as soon as the user interacts; never pull them back while reading.
   const root=document.getElementById("workspace-main")??document.body;
   space=document.createElement("div");space.dataset.sectionScrollSpace="";space.setAttribute("aria-hidden","true");
   space.style.cssText="height:0;min-height:0;margin:0;padding:0;border:0;flex-shrink:0;pointer-events:none";
   root.append(space);
   observer=new MutationObserver(align);observer.observe(root,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:["hidden","open"]});
   resize=new ResizeObserver(align);resize.observe(root);
   interactions.forEach(event=>window.addEventListener(event,stop,{passive:true}));
   window.addEventListener("resize",align);
   timer=setTimeout(stop,15000);align();
  }
  function sameSection(event:MouseEvent){
   if(event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
   const link=(event.target as Element|null)?.closest<HTMLAnchorElement>("a[href]");
   if(!link||link.target||link.hasAttribute("download"))return;
   const url=new URL(link.href,window.location.href);
   if(url.origin===location.origin&&url.pathname===location.pathname&&url.search===location.search&&url.hash===location.hash&&sections.has(url.hash.slice(1))){event.preventDefault();reveal();}
  }
  reveal();window.addEventListener("hashchange",reveal);
  window.addEventListener("click",sameSection);
  return()=>{stop();removeSpace();window.removeEventListener("hashchange",reveal);window.removeEventListener("click",sameSection);};
 },[]);
 return null;
}
