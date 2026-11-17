export function scoreTone(score: number) {
  if (score >= 80) return "text-success";
  if (score >= 60) return "text-gold";
  return "text-coral";
}

export function ScoreRing({ score, size = 96 }: { score: number; size?: number }) {
  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.max(0, Math.min(100, score)) / 100) * circumference;
  const stroke = score >= 80 ? "var(--success)" : score >= 60 ? "var(--warning)" : "var(--danger)";
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 88 88" className="h-full w-full -rotate-90">
        <circle cx="44" cy="44" r={radius} stroke="var(--line)" strokeWidth="7" fill="none" />
        <circle
          cx="44"
          cy="44"
          r={radius}
          stroke={stroke}
          strokeWidth="7"
          fill="none"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
        />
      </svg>
      <div className={`absolute inset-0 grid place-items-center font-display text-2xl ${scoreTone(score)}`}>
        {Math.round(score)}
      </div>
    </div>
  );
}
