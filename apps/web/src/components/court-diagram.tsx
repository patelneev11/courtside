import type { DrillContent } from "@/db/schema";

// Top-down doubles court, 36 ft x 78 ft, drawn at 100 x 216 units. Net at y = 108.
const W = 100;
const H = 216;
const SINGLES = 12.5; // 4.5 ft alley
const SERVICE = 58.2; // service line 21 ft from the net

/** Filled top-down athlete silhouette: shoulders, arms, head. No stick figures. */
function Athlete({ x, y, label }: { x: number; y: number; label: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cx="0" cy="0" rx="7" ry="3.6" className="fill-primary" />
      <ellipse cx="-6.2" cy="1.8" rx="1.8" ry="3" className="fill-primary" />
      <ellipse cx="6.2" cy="1.8" rx="1.8" ry="3" className="fill-primary" />
      <circle cx="0" cy="-0.4" r="2.8" className="fill-primary stroke-bg" strokeWidth="0.6" />
      <text y="-6" textAnchor="middle" className="fill-ink text-[5px] font-semibold">{label}</text>
    </g>
  );
}

export function CourtDiagram({ drill, title }: { drill: DrillContent; title: string }) {
  const pts = drill.ballPath.map((p) => ({ x: p.x * W, y: p.y * H }));
  const path = pts.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`-8 -10 ${W + 16} ${H + 20}`} role="img" aria-label={`Court diagram for ${title}`} className="h-auto w-full max-w-60">
      <rect x="0" y="0" width={W} height={H} rx="1" className="fill-accent" />
      <g className="stroke-bg" strokeWidth="0.8" fill="none">
        <rect x="0" y="0" width={W} height={H} />
        <line x1={SINGLES} y1="0" x2={SINGLES} y2={H} />
        <line x1={W - SINGLES} y1="0" x2={W - SINGLES} y2={H} />
        <line x1={SINGLES} y1={108 - SERVICE} x2={W - SINGLES} y2={108 - SERVICE} />
        <line x1={SINGLES} y1={108 + SERVICE} x2={W - SINGLES} y2={108 + SERVICE} />
        <line x1={W / 2} y1={108 - SERVICE} x2={W / 2} y2={108 + SERVICE} />
        <line x1="-4" y1="108" x2={W + 4} y2="108" strokeWidth="1.6" />
      </g>
      {pts.length > 1 && (
        <>
          <path d={path} fill="none" className="stroke-primary" strokeWidth="1" strokeDasharray="2.5 2" />
          <circle r="2" className="fill-bg">
            <animateMotion dur={`${Math.max(1.5, pts.length * 0.8)}s`} repeatCount="indefinite" path={path} />
          </circle>
        </>
      )}
      {drill.players.map((p, i) => (
        <Athlete key={i} x={p.x * W} y={p.y * H} label={p.label} />
      ))}
    </svg>
  );
}
