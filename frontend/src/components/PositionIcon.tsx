import type {ReactNode} from "react";

export function PositionIcon({kind}:{kind:"search"|"refresh"|"role"|"document"|"arrow"|"clock"}) {
  const drawings:Record<typeof kind,ReactNode>={
    search:<><circle cx="10" cy="10" r="6.5"/><path d="m15 15 5 5"/></>,
    refresh:<><path d="M20 7v5h-5M4 17v-5h5"/><path d="M5 8a7.5 7.5 0 0 1 13-2l2 3M4 15l2 3a7.5 7.5 0 0 0 13-2"/></>,
    role:<><rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V3h8v4M3 12a24 24 0 0 0 18 0M10 13h4"/></>,
    document:<><path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6M9 16h4"/></>,
    arrow:<path d="M4 12h15m-6-6 6 6-6 6"/>,
    clock:<><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
  };
  return <svg aria-hidden="true" focusable="false" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">{drawings[kind]}</svg>;
}
