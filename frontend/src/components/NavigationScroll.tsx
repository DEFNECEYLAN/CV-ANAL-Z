"use client";

import {useEffect,useLayoutEffect,useRef} from "react";
import {usePathname} from "next/navigation";

/** Page changes start at the top; explicit section links keep their destination. */
export function NavigationScroll(){
  const pathname=usePathname();
  const previousPath=useRef(pathname);
  useEffect(()=>{
    // The browser must not restore a previous page's offset after our route reset.
    // Explicit recruiter list return positions are still handled by that workspace.
    const previous=window.history.scrollRestoration;
    window.history.scrollRestoration="manual";
    return()=>{window.history.scrollRestoration=previous;};
  },[]);
  useLayoutEffect(()=>{
    if(previousPath.current===pathname)return;
    previousPath.current=pathname;
    if(window.location.hash)return;
    window.scrollTo({top:0,left:0,behavior:"instant"});
    // Run after the router's own scroll handling, without waiting for API requests.
    const frame=requestAnimationFrame(()=>{
      if(!window.location.hash)window.scrollTo({top:0,left:0,behavior:"instant"});
    });
    return()=>cancelAnimationFrame(frame);
  },[pathname]);

  return null;
}
