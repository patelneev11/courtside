import type { DrillContent } from "@/db/schema";

// Top-down doubles court, 36 ft x 78 ft, drawn at 100 x 216 units inside a forest-green stadium apron.
const W = 100;
const H = 216;
const SINGLES = 12.5; // 4.5 ft alley
const SERVICE = 58.2; // service line 21 ft from the net

/** Clean overhead athletic tennis silhouette (shoulders, racket-side extension, head). Zero stick figures. */
function Athlete({ x, y, label, facingDown }: { x: number; y: number; label: string; facingDown: boolean }) {
  const dir = facingDown ? 1 : -1;
  return (
    <g transform={`translate(${x} ${y})`}>
      <g transform={`scale(0.86 ${0.86 * dir})`}>
        {/* Subtle drop shadow */}
        <ellipse cx="0" cy="1.2" rx="7.2" ry="3" fill="#111315" opacity="0.22" />
        {/* Racket held out on forehand side */}
        <line x1="6" y1="1.5" x2="10.2" y2="5" stroke="#F9F9F7" strokeWidth="1.2" strokeLinecap="round" />
        <ellipse cx="12" cy="6.6" rx="2.1" ry="3.2" transform="rotate(-38 12 6.6)" fill="none" stroke="#F9F9F7" strokeWidth="1.1" />
        {/* Smooth tapered athletic shoulders & arms */}
        <path
          d="M -7.2 0.5 C -6.5 -2.6 -3 -4 0 -4 C 3 -4 6.5 -2.6 7.2 0.5 C 7.6 2.3 6 3.4 4.2 2.7 L 2.6 1.9 L -2.6 1.9 L -4.2 2.7 C -6 3.4 -7.6 2.3 -7.2 0.5 Z"
          fill="#F9F9F7"
        />
        {/* Head */}
        <circle cx="0" cy="-0.4" r="2.8" fill="#1B4332" stroke="#F9F9F7" strokeWidth="1.1" />
      </g>
      <text
        y={facingDown ? -7 : 10.5}
        textAnchor="middle"
        fill="#F9F9F7"
        fillOpacity="0.92"
        className="font-mono text-[4.4px] font-semibold uppercase tracking-[0.12em]"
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
        <Athlete key={i} x={p.x * W} y={p.y * H} label={p.label} facingDown={p.y < 0.5} />
      ))}
    </svg>
  );
}
