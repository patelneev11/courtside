import type { DrillContent } from "@/db/schema";

// Top-down doubles court, 36 ft x 78 ft, drawn at 100 x 216 units inside a forest-green stadium apron.
const W = 100;
const H = 216;
const SINGLES = 12.5; // 4.5 ft alley
const SERVICE = 58.2; // service line 21 ft from the net

/** Filled top-down athletic silhouette (shoulders, arms, racket-side turn, head). Zero stick figures. */
function Athlete({ x, y, label }: { x: number; y: number; label: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cx="0" cy="0" rx="7.2" ry="3.4" fill="#111315" opacity="0.28" transform="translate(0 1.4)" />
      <ellipse cx="0" cy="0" rx="6.8" ry="3.2" fill="#F9F9F7" />
      <ellipse cx="-6" cy="1.6" rx="1.7" ry="2.8" fill="#F9F9F7" />
      <ellipse cx="6" cy="1.6" rx="1.7" ry="2.8" fill="#F9F9F7" />
      <circle cx="0" cy="-0.4" r="2.7" fill="#1B4332" stroke="#F9F9F7" strokeWidth="0.9" />
      <rect x="-14" y="-12.5" width="28" height="7" rx="3.5" fill="#111315" opacity="0.72" />
      <text y="-7.4" textAnchor="middle" fill="#F9F9F7" className="font-mono text-[4.5px] font-semibold">
        {label}
      </text>
    </g>
  );
}

export function CourtDiagram({ drill, title }: { drill: DrillContent; title: string }) {
  const pts = drill.ballPath.map((p) => ({ x: p.x * W, y: p.y * H }));
  const path = pts.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  return (
    <svg
      viewBox={`-14 -16 ${W + 28} ${H + 32}`}
      role="img"
      aria-label={`Court diagram for ${title}`}
      className="h-auto w-full max-w-64 rounded-2xl shadow-sm"
    >
      {/* Roland-Garros Forest Green stadium apron */}
      <rect x="-14" y="-16" width={W + 28} height={H + 32} rx="8" className="fill-accent" />
      {/* Terracotta Clay Court surface */}
      <rect x="0" y="0" width={W} height={H} rx="1" className="fill-primary" />
      {/* Crisp Chalk court lines */}
      <g stroke="#F9F9F7" strokeWidth="1" fill="none" strokeOpacity="0.94">
        <rect x="0" y="0" width={W} height={H} />
        <line x1={SINGLES} y1="0" x2={SINGLES} y2={H} />
        <line x1={W - SINGLES} y1="0" x2={W - SINGLES} y2={H} />
        <line x1={SINGLES} y1={108 - SERVICE} x2={W - SINGLES} y2={108 - SERVICE} />
        <line x1={SINGLES} y1={108 + SERVICE} x2={W - SINGLES} y2={108 + SERVICE} />
        <line x1={W / 2} y1={108 - SERVICE} x2={W / 2} y2={108 + SERVICE} />
        {/* Center service marks */}
        <line x1={W / 2} y1="0" x2={W / 2} y2="3.2" />
        <line x1={W / 2} y1={H - 3.2} x2={W / 2} y2={H} />
        {/* Net & posts */}
        <line x1="-5" y1="108" x2={W + 5} y2="108" strokeWidth="1.8" />
      </g>
      <circle cx="-5" cy="108" r="1.5" fill="#F9F9F7" />
      <circle cx={W + 5} cy="108" r="1.5" fill="#F9F9F7" />
      {pts.length > 1 && (
        <>
          <path d={path} fill="none" stroke="#F9F9F7" strokeOpacity="0.7" strokeWidth="1.1" strokeDasharray="3 2.5" />
          <circle r="2.5" fill="#F9F9F7">
            <animateMotion dur={`${Math.max(1.6, pts.length * 0.8)}s`} repeatCount="indefinite" path={path} />
          </circle>
        </>
      )}
      {drill.players.map((p, i) => (
        <Athlete key={i} x={p.x * W} y={p.y * H} label={p.label} />
      ))}
    </svg>
  );
}
