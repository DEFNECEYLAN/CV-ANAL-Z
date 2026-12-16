import Link from "next/link";
import type {MouseEventHandler} from "react";

export function Brand({href="/",label="CvDoJo ana sayfa",onClick}:{href?:string;label?:string;onClick?:MouseEventHandler<HTMLAnchorElement>}){
  return <Link href={href} onClick={onClick} className="wordmark site-brand" aria-label={label}><span className="site-brand-symbol" aria-hidden="true">C<span>↗</span></span><span className="site-brand-name">CvDoJo</span><span className="site-brand-caption" aria-hidden="true">YETKİNLİK<br/>PLATFORMU</span></Link>;
}
