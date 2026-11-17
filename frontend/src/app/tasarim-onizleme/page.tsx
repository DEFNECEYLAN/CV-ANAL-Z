import type {Metadata} from "next";
import Link from "next/link";
import HomePage from "./RefinedHome";
import {PreviewMotion} from "./PreviewMotion";
import "./refinements.css";

export const metadata:Metadata={title:"CvDoJo | Ana Sayfa Tasarım Önizlemesi",robots:{index:false,follow:false}};

export default function HomeDesignPreview(){
  return <div className="home-refinement"><div className="refinement-notice"><p>Ana sayfa tasarım önizlemesi</p><Link href="/">Ana sayfaya dön ↗</Link></div><PreviewMotion><HomePage/></PreviewMotion></div>;
}
