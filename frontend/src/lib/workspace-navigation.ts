export function recruiterReturnPath(){
  if(typeof window==="undefined")return "/ik";
  const value=sessionStorage.getItem("cvdojo:ik-list")||"/ik";
  return value==="/ik"||value.startsWith("/ik?")?value:"/ik";
}

export function rememberRecruiterScroll(){
  sessionStorage.setItem("cvdojo:ik-list-scroll",JSON.stringify({path:window.location.pathname+window.location.search,top:window.scrollY}));
}

export function restoreRecruiterScroll(){
  const value=sessionStorage.getItem("cvdojo:ik-list-scroll");
  if(!value)return;
  sessionStorage.removeItem("cvdojo:ik-list-scroll");
  try{
    const saved=JSON.parse(value);
    if(saved.path===window.location.pathname+window.location.search&&Number.isFinite(saved.top)&&saved.top>=0)window.scrollTo({top:Math.min(saved.top,10000000),behavior:"instant"});
  }catch{/* An invalid browser-only position can be discarded. */}
}
