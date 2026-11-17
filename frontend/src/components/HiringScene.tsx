const steps = ["Başvuru", "İnceleme", "Sınav", "Karar"];

export function HiringScene() {
  return (
    <div className="hiring-scene border border-line bg-card">
      <svg viewBox="0 0 520 320" className="h-auto w-full" role="img" aria-label="Aday özgeçmişini uzatıyor, işe alım uzmanı masada inceliyor">
        <rect width="520" height="320" fill="var(--paper)" />
        <g opacity="0.45" stroke="var(--line)" strokeWidth="1">
          {Array.from({ length: 8 }, (_, i) => (
            <line key={`v${i}`} x1={40 + i * 60} y1="16" x2={40 + i * 60} y2="250" />
          ))}
          {Array.from({ length: 5 }, (_, i) => (
            <line key={`h${i}`} x1="24" y1={28 + i * 48} x2="496" y2={28 + i * 48} />
          ))}
        </g>

        <ellipse cx="150" cy="286" rx="70" ry="8" fill="var(--surface-shadow)" />
        <ellipse cx="372" cy="286" rx="92" ry="8" fill="var(--surface-shadow)" />

        <g className="figure-bob">
          <rect x="108" y="246" width="14" height="40" rx="3" fill="var(--ink)" />
          <rect x="134" y="246" width="14" height="40" rx="3" fill="var(--ink)" />
          <rect x="96" y="168" width="64" height="86" rx="14" fill="var(--accent)" />
          <rect x="118" y="154" width="18" height="20" fill="#e6c4aa" />
          <circle cx="127" cy="136" r="24" fill="#e6c4aa" />
          <path d="M106 132c1-24 42-26 44 0-2-10-10-16-22-16s-20 6-22 16z" fill="var(--ink)" />
          <circle cx="136" cy="138" r="1.8" fill="var(--ink)" />
          <path d="M96 196c-14 10-16 28-8 40" fill="none" stroke="#e6c4aa" strokeWidth="8" strokeLinecap="round" />
          <path d="M158 188c18 8 30 20 34 34" fill="none" stroke="#e6c4aa" strokeWidth="8" strokeLinecap="round" />
        </g>

        <g className="paper-float">
          <rect x="188" y="176" width="56" height="72" rx="3" fill="#fff" stroke="var(--accent)" strokeWidth="1.5" />
          <rect x="198" y="188" width="26" height="4" fill="var(--accent)" />
          <rect x="198" y="198" width="36" height="3" fill="var(--line)" />
          <rect x="198" y="206" width="32" height="3" fill="var(--line)" />
          <rect x="198" y="214" width="28" height="3" fill="var(--line)" />
          <rect className="scan-bar" x="196" y="184" width="40" height="3" fill="var(--accent)" opacity="0.35" />
          <path className="draw-check" d="M206 232l6 6 12-14" fill="none" stroke="var(--accent)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </g>

        <g className="stack-a">
          <rect x="248" y="46" width="72" height="90" rx="3" fill="#fff" stroke="var(--line)" />
          <rect x="258" y="58" width="36" height="5" fill="var(--warning)" />
          <rect x="258" y="70" width="48" height="3" fill="var(--accent-tint)" />
          <rect x="258" y="78" width="42" height="3" fill="var(--accent-tint)" />
        </g>
        <g className="stack-b">
          <rect x="268" y="62" width="72" height="90" rx="3" fill="#fff" stroke="var(--line)" />
          <rect x="278" y="74" width="36" height="5" fill="var(--accent)" />
          <rect x="278" y="86" width="48" height="3" fill="var(--accent-tint)" />
          <rect x="278" y="94" width="40" height="3" fill="var(--accent-tint)" />
        </g>

        <g className="figure-bob figure-late">
          <rect x="372" y="178" width="52" height="74" rx="12" fill="var(--accent-hover)" />
          <rect x="386" y="164" width="16" height="18" fill="#e6c4aa" />
          <circle cx="394" cy="148" r="22" fill="#e6c4aa" />
          <path d="M374 144c2-22 40-22 42 2-4-10-12-14-21-14s-17 4-21 12z" fill="var(--muted)" />
          <circle cx="386" cy="150" r="1.8" fill="var(--ink)" />
          <path d="M372 200c-18 12-22 28-8 40" fill="none" stroke="#e6c4aa" strokeWidth="8" strokeLinecap="round" />
        </g>

        <g>
          <rect x="286" y="252" width="188" height="10" rx="2" fill="var(--accent-line)" />
          <rect x="304" y="262" width="8" height="22" fill="var(--accent-line)" />
          <rect x="448" y="262" width="8" height="22" fill="var(--accent-line)" />
          <rect x="318" y="236" width="78" height="8" rx="2" fill="var(--ink)" />
          <rect x="324" y="196" width="66" height="42" rx="3" fill="var(--ink)" />
          <rect x="328" y="200" width="58" height="34" rx="2" fill="var(--paper)" />
          <rect className="bar bar-1" x="336" y="218" width="7" height="12" fill="var(--accent)" />
          <rect className="bar bar-2" x="348" y="212" width="7" height="18" fill="var(--accent)" />
          <rect className="bar bar-3" x="360" y="216" width="7" height="14" fill="var(--warning)" />
          <rect className="bar bar-4" x="372" y="208" width="7" height="22" fill="var(--accent)" />
        </g>

        <g className="badge-pop">
          <circle cx="262" cy="168" r="18" fill="#fff" stroke="var(--accent)" strokeWidth="1.5" />
          <text x="262" y="172" textAnchor="middle" fontSize="11" fontWeight="600" fill="var(--ink)">
            82
          </text>
        </g>
      </svg>

      <div className="relative border-t border-line px-4 py-3">
        <div className="absolute top-0 left-[12%] h-0.5 w-3/4 bg-sand">
          <span className="traveler" />
        </div>
        <ol className="grid grid-cols-4 text-center text-[11px] text-muted">
          {steps.map((step) => (
            <li key={step} className="pt-2">
              {step}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
