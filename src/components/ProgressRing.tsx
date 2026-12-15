export function ProgressRing({
  size,
  strokeWidth,
  pct,
  color,
  trackColor = "var(--surface-alt)",
  children,
}: {
  size: number;
  strokeWidth: number;
  pct: number;
  color: string;
  trackColor?: string;
  children?: React.ReactNode;
}) {
  const r = (size - strokeWidth) / 2;
  const c = 2 * Math.PI * r;
  const ratio = Math.min(1, Math.max(0, pct));
  const offset = c * (1 - ratio);

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: "rotate(-90deg)" }} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={trackColor} strokeWidth={strokeWidth} />
        {/* À 0 %, l'embout arrondi d'un tracé vide dessinerait quand même un point : pas de tracé du tout. */}
        {ratio > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={offset}
            className="kl-ring-anim"
            style={{ "--kl-c": c } as React.CSSProperties}
          />
        )}
      </svg>
      {children && (
        <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
      )}
    </div>
  );
}
