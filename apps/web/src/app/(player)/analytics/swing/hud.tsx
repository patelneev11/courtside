"use client";

import { useState } from "react";
import type { SwingClip, SwingFrame } from "@/lib/sample/analytics";

// Midnight Court Charcoal backdrop with Illuminated Clay Orange (#E06D44) and Deep Emerald (#245943) telemetry.
const GLOW = { filter: "drop-shadow(0 0 4px currentColor)" };

function TelemetryViewport({
  frame,
  t,
  duration,
  label,
  isIdeal = false,
}: {
  frame: SwingFrame;
  t: number;
  duration: number;
  label: string;
  isIdeal?: boolean;
}) {
  const progress = Math.max(0, Math.min(1, t / duration));
  // Point along the quadratic Bezier swing path M24 134 Q74 114 118 34
  const inv = 1 - progress;
  const px = inv * inv * 24 + 2 * inv * progress * 74 + progress * progress * 118;
  const py = inv * inv * 134 + 2 * inv * progress * 114 + progress * progress * 34;

  const accentColor = isIdeal ? "#245943" : "#E06D44";
  // Geometric knee-bend angle vector centered at (70, 134): sharper angle for deeper knee bend.
  const halfRad = ((frame.kneeBendDeg * Math.PI) / 180) / 2;
  const arm = 18;
  const kx1 = 70 - Math.sin(halfRad) * arm;
  const ky1 = 134 - Math.cos(halfRad) * arm;
  const kx2 = 70 + Math.sin(halfRad) * arm;
  const ky2 = 134 - Math.cos(halfRad) * arm;

  return (
    <figure className="flex flex-col overflow-hidden rounded-2xl border border-[#245943]/55 bg-[#111315]">
      <div className="relative aspect-[5/4.4] overflow-hidden">
        {/* Subtle biomechanical court-grid lines */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(36,89,67,0.45) 1px, transparent 1px), linear-gradient(to bottom, rgba(36,89,67,0.45) 1px, transparent 1px)",
            backgroundSize: "28px 28px",
          }}
        />

        {/* Minimal corner label + phase */}
        <div className="absolute inset-x-3 top-3 z-10 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#111315]/80 px-2.5 py-0.5 text-[11px] font-medium text-[#F4F4F2] backdrop-blur-xs">
            <span className={`size-1.5 rounded-full ${isIdeal ? "bg-[#245943]" : "bg-[#E06D44]"}`} aria-hidden />
            {label}
          </span>
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#9CA3AF]">
            {frame.phase}
          </span>
        </div>

        {/* Pure Hawk-Eye kinetic arc & rotation axis visualization */}
        <svg viewBox="0 0 140 160" role="img" aria-label={`${label} swing telemetry`} className="h-full w-full">
          {/* Concentric calibration rings */}
          <g fill="none" stroke="#245943" strokeOpacity="0.28" strokeWidth="0.75">
            <circle cx="70" cy="88" r="24" />
            <circle cx="70" cy="88" r="46" strokeDasharray="2 3" />
            <line x1="16" y1="88" x2="124" y2="88" strokeOpacity="0.2" />
            <line x1="70" y1="30" x2="70" y2="146" strokeOpacity="0.2" />
          </g>

          {/* Hip rotation axis (Deep Emerald) */}
          <g style={{ color: "#245943", ...GLOW }}>
            <line
              x1="44"
              y1="88"
              x2="96"
              y2="88"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              transform={`rotate(${frame.hipTurnDeg / 2.2} 70 88)`}
            />
            <circle cx="44" cy="88" r="2" fill="currentColor" transform={`rotate(${frame.hipTurnDeg / 2.2} 70 88)`} />
            <circle cx="96" cy="88" r="2" fill="currentColor" transform={`rotate(${frame.hipTurnDeg / 2.2} 70 88)`} />
          </g>

          {/* Shoulder rotation axis (Illuminated Clay Orange) */}
          <g style={{ color: "#E06D44", ...GLOW }}>
            <line
              x1="38"
              y1="88"
              x2="102"
              y2="88"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              transform={`rotate(${frame.shoulderTurnDeg / 2.2} 70 88)`}
            />
            <circle cx="38" cy="88" r="2.1" fill="currentColor" transform={`rotate(${frame.shoulderTurnDeg / 2.2} 70 88)`} />
            <circle cx="102" cy="88" r="2.1" fill="currentColor" transform={`rotate(${frame.shoulderTurnDeg / 2.2} 70 88)`} />
          </g>

          {/* Knee-bend angle vector (Deep Emerald, dynamic to frame.kneeBendDeg) */}
          <g style={{ color: "#245943", ...GLOW }}>
            <polyline
              points={`${kx1.toFixed(1)},${ky1.toFixed(1)} 70,134 ${kx2.toFixed(1)},${ky2.toFixed(1)}`}
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="70" cy="134" r="2" fill="currentColor" />
          </g>

          {/* Racket low-to-high swing trajectory */}
          <path
            d="M24 134 Q74 114 118 34"
            fill="none"
            stroke={accentColor}
            strokeOpacity="0.45"
            strokeWidth="1.4"
            strokeDasharray="3 2.5"
          />

          {/* Live contact / racket-head reticle */}
          <g style={{ color: accentColor, ...GLOW }}>
            <circle cx={px} cy={py} r="3.6" fill="currentColor" />
            <circle cx={px} cy={py} r="8.5" fill="none" stroke="currentColor" strokeWidth="0.9" strokeOpacity="0.55" />
            <line x1={px - 12} y1={py} x2={px - 6} y2={py} stroke="currentColor" strokeWidth="0.8" strokeOpacity="0.6" />
            <line x1={px + 6} y1={py} x2={px + 12} y2={py} stroke="currentColor" strokeWidth="0.8" strokeOpacity="0.6" />
          </g>
        </svg>
      </div>

      {/* Clean monospace telemetry bar */}
      <figcaption className="grid grid-cols-3 gap-x-3 gap-y-2 border-t border-white/8 bg-[#1A1F1E]/75 px-3.5 py-2.5 font-mono text-[11px] tabular-nums text-[#F4F4F2]">
        <div>
          <span className="block text-[9.5px] uppercase tracking-wider text-[#9CA3AF]">Shoulders</span>
          <span className="text-[#E06D44]">{frame.shoulderTurnDeg}°</span>
        </div>
        <div>
          <span className="block text-[9.5px] uppercase tracking-wider text-[#9CA3AF]">Hips</span>
          <span>{frame.hipTurnDeg}°</span>
        </div>
        <div>
          <span className="block text-[9.5px] uppercase tracking-wider text-[#9CA3AF]">Knee</span>
          <span>{frame.kneeBendDeg}°</span>
        </div>
        {frame.contactHeightIn !== null && (
          <div>
            <span className="block text-[9.5px] uppercase tracking-wider text-[#9CA3AF]">Contact</span>
            <span className="text-[#E06D44]">{frame.contactHeightIn} in</span>
          </div>
        )}
        {frame.racketSpeedMph !== null && (
          <div className="col-span-2">
            <span className="block text-[9.5px] uppercase tracking-wider text-[#9CA3AF]">Racket speed</span>
            <span className="text-[#E06D44]">{frame.racketSpeedMph} mph</span>
          </div>
        )}
      </figcaption>
    </figure>
  );
}

export function SwingHud({ clip }: { clip: SwingClip }) {
  const [t, setT] = useState(clip.frames[1]?.atSeconds ?? clip.frames[0].atSeconds);
  const nearest = clip.frames.reduce(
    (best, f, i) => (Math.abs(f.atSeconds - t) < Math.abs(clip.frames[best].atSeconds - t) ? i : best),
    0,
  );
  const snap = () => setT(clip.frames[nearest].atSeconds);

  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-2">
        <TelemetryViewport frame={clip.frames[nearest]} t={t} duration={clip.durationSeconds} label="You" />
        <TelemetryViewport frame={clip.ideal[nearest]} t={t} duration={clip.durationSeconds} label="Ideal form" isIdeal />
      </div>
      <div className="mt-4 rounded-xl border border-ink/8 bg-surface/60 px-4 py-3 dark:border-accent/35 dark:bg-bg/60">
        <label htmlFor="scrub" className="sr-only">Scrub through the swing</label>
        <input
          id="scrub"
          type="range"
          min={0}
          max={clip.durationSeconds}
          step={0.05}
          value={t}
          onChange={(e) => setT(Number(e.target.value))}
          onPointerUp={snap}
          onKeyUp={snap}
          className="w-full cursor-pointer accent-primary"
          aria-valuetext={`${t.toFixed(2)} seconds, ${clip.frames[nearest].phase}`}
        />
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          {clip.frames.map((f, i) => (
            <button
              key={f.phase}
              type="button"
              onClick={() => setT(f.atSeconds)}
              aria-pressed={i === nearest}
              className="chip"
            >
              {f.phase}
            </button>
          ))}
          <span className="ml-auto font-mono text-xs font-medium tabular-nums text-muted">
            {t.toFixed(2)} s
          </span>
        </div>
      </div>
    </div>
  );
}
