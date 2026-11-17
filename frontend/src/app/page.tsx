import RefinedHome from "./tasarim-onizleme/RefinedHome";
import {PreviewMotion} from "./tasarim-onizleme/PreviewMotion";
import "./tasarim-onizleme/refinements.css";

export default function HomePage() {
  return <div className="home-refinement"><PreviewMotion><RefinedHome/></PreviewMotion></div>;
}
