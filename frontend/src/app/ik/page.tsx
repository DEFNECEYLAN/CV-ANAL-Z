import {Suspense} from "react";
import RecruiterWorkspace from "./RecruiterWorkspace";

export default function BoardPage(){return <Suspense fallback={<p role="status">Başvurular hazırlanıyor…</p>}><RecruiterWorkspace/></Suspense>;}
