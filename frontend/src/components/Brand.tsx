import Link from "next/link";

export function Brand(){
  return <Link href="/" className="wordmark site-brand" aria-label="CvDoJo ana sayfa"><span className="site-brand-symbol" aria-hidden="true">C<span>↗</span></span><span className="site-brand-name">CvDoJo</span><span className="site-brand-caption" aria-hidden="true">YETKİNLİK<br/>PLATFORMU</span></Link>;
}
