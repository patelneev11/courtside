import type { DrillContent } from "@/db/schema";

// Top-down doubles court, 36 ft x 78 ft, drawn at 100 x 216 units inside a forest-green stadium apron.
const W = 100;
const H = 216;
const SINGLES = 12.5; // 4.5 ft alley
const SERVICE = 58.2; // service line 21 ft from the net

/** Minimal Hawk-Eye style tactical court position marker. */
function PositionMarker({ x, y, label, topHalf }: { x: number; y: number; label: string; topHalf: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r="6" fill="#F9F9F7" fillOpacity="0.18" />
      <circle r="3.2" fill="#F9F9F7" />
      <circle r="1.4" fill="#1B4332" />
      <text
        y={topHalf ? -8.5 : 11}
        textAnchor="middle"
        fill="#F9F9F7"
        fillOpacity="0.92"
        className="font-mono text-[4.4px] font-semibold uppercase tracking-[0.14em]"
      >
        {label}
      </text>
    </g>
  );
}

export function CourtDiagram({ drill, title }: { drill: DrillContent; title: string }) {
  const pts = drill.ballPath.map((p) => ({ x: p.x * W, y: p.y * H }));
  const path = pts.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const target = pts[pts.length - 1];

  return (
    <svg
      viewBox={`-14 -16 ${W + 28} ${H + 32}`}
      role="img"
      aria-label={`Court diagram for ${title}`}
      className="h-auto w-full max-w-60 rounded-2xl"
    >
      {/* Roland-Garros Forest Green stadium apron */}
      <rect x="-14" y="-16" width={W + 28} height={H + 32} rx="8" className="fill-accent" />
      {/* Terracotta Clay Court surface */}
      <rect x="0" y="0" width={W} height={H} rx="1" className="fill-primary" />
      {/* Crisp Chalk court lines */}
      <g stroke="#F9F9F7" strokeWidth="0.9" fill="none" strokeOpacity="0.92">
        <rect x="0" y="0" width={W} height={H} />
        <line x1={SINGLES} y1="0" x2={SINGLES} y2={H} />
        <line x1={W - SINGLES} y1="0" x2={W - SINGLES} y2={H} />
        <line x1={SINGLES} y1={108 - SERVICE} x2={W - SINGLES} y2={108 - SERVICE} />
        <line x1={SINGLES} y1={108 + SERVICE} x2={W - SINGLES} y2={108 + SERVICE} />
        <line x1={W / 2} y1={108 - SERVICE} x2={W / 2} y2={108 + SERVICE} />
        {/* Center service marks */}
        <line x1={W / 2} y1="0" x2={W / 2} y2="3" />
        <line x1={W / 2} y1={H - 3} x2={W / 2} y2={H} />
        {/* Net & posts */}
        <line x1="-4.5" y1="108" x2={W + 4.5} y2="108" strokeWidth="1.5" />
      </g>
      <circle cx="-4.5" cy="108" r="1.3" fill="#F9F9F7" />
      <circle cx={W + 4.5} cy="108" r="1.3" fill="#F9F9F7" />
      {pts.length > 1 && (
        <>
          <path d={path} fill="none" stroke="#F9F9F7" strokeOpacity="0.6" strokeWidth="1" strokeDasharray="2.5 2.5" />
          {target && (
            <circle cx={target.x} cy={target.y} r="4" fill="none" stroke="#F9F9F7" strokeOpacity="0.55" strokeWidth="0.9" />
          )}
          <circle r="2.2" fill="#F9F9F7">
            <animateMotion dur={`${Math.max(1.8, pts.length * 0.85)}s`} repeatCount="indefinite" path={path} />
          </circle>
        </>
      )}
      {drill.players.map((p, i) => (
        <PositionMarker key={i} x={p.x * W} y={p.y * H} label={p.label} topHalf={p.y < 0.5} />
      ))}
    </svg>
  );
}
