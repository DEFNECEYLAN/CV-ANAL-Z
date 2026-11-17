import type {ReactNode} from "react";

type IconKind = "document" | "target" | "skills" | "assessment" | "team";

export function ProcessIcon({kind, className=""}: {kind: IconKind; className?: string}) {
  const paths: Record<IconKind, ReactNode> = {
    document: <><path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6M9 16h4"/><path className="icon-check" d="m14 18 2 2 4-5"/></>,
    target: <><circle cx="11" cy="13" r="8"/><circle cx="11" cy="13" r="4"/><path d="m11 13 9-9M16 4h4v4"/></>,
    skills: <><path d="M5 6v12M5 6h13M5 12h9M5 18h13"/><circle cx="5" cy="6" r="2"/><circle cx="5" cy="12" r="2"/><circle cx="5" cy="18" r="2"/><path d="m16 11 2 2 3-4"/></>,
    assessment: <><path d="M5 4h14v17H5zM9 4V2h6v2M9 9h6M9 13h3"/><circle cx="16" cy="16" r="4"/><path d="M16 14v2l1 1"/></>,
    team: <><circle cx="9" cy="7" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M16 4a3 3 0 0 1 0 6M18 13a5 5 0 0 1 3 5v3"/></>,
  };
  return <svg className={`process-icon ${className}`} width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{paths[kind]}</svg>;
}
