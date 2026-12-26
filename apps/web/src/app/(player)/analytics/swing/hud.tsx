"use client";

import { useState } from "react";
import type { SwingClip, SwingFrame } from "@/lib/sample/analytics";
import { PlayerSilhouette } from "@/components/silhouette";

// The HUD backdrop stays Midnight Court Charcoal in both Day & Night Session modes,
// with Illuminated Clay Orange (#E06D44) and Deep Emerald (#245943) glowing kinetic lines.
const GLOW = { filter: "drop-shadow(0 0 4px currentColor)" };

/** One figure with kinetic tracking lines (shoulders, hips, knee, swing path) and holographic callout tags. */
function Figure({ frame, t, duration, label, isIdeal = false }: { frame: SwingFrame; t: number; duration: number; label: string; isIdeal?: boolean }) {
  const progress = t / duration;
  const px = 20 + progress * 70;
  const py = 120 - Math.sin(progress * Math.PI) * 40 - progress * 50;

  return (
    <figure className="relative aspect-[5/6] overflow-hidden rounded-2xl border border-[#245943]/60 bg-[#111315]">
      {/* Subtle biomechanical court-grid lines */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-25"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(36,89,67,0.5) 1px, transparent 1px), linear-gradient(to bottom, rgba(36,89,67,0.5) 1px, transparent 1px)",
          backgroundSize: "24px 24px",
        }}
      />
      <PlayerSilhouette
        label={label}
        className={`absolute inset-x-0 bottom-0 mx-auto h-[84%] fill-current ${isIdeal ? "text-[#245943]/45" : "text-[#F4F4F2]/18"}`}
      />
      <svg viewBox="0 0 100 160" className="absolute inset-x-0 bottom-0 mx-auto h-[84%]" aria-hidden>
        {/* Racket swing arc */}
        <path
          d="M20 120 Q50 110 90 30"
          fill="none"
          stroke="#E06D44"
          strokeOpacity="0.45"
          strokeWidth="1.2"
          strokeDasharray="2.5 2"
        />
        {/* Shoulder rotation & contact point (Illuminated Clay Orange) */}
        <g style={{ color: "#E06D44", ...GLOW }}>
          <line
            x1="36"
            y1="35"
            x2="66"
            y2="35"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            transform={`rotate(${frame.shoulderTurnDeg / 4} 51 35)`}
          />
          <circle cx="36" cy="35" r="1.6" fill="currentColor" transform={`rotate(${frame.shoulderTurnDeg / 4} 51 35)`} />
          <circle cx="66" cy="35" r="1.6" fill="currentColor" transform={`rotate(${frame.shoulderTurnDeg / 4} 51 35)`} />
          <circle cx={px} cy={py} r="3.4" fill="currentColor" />
          <circle cx={px} cy={py} r="6.5" fill="none" stroke="currentColor" strokeWidth="0.7" strokeOpacity="0.55" />
        </g>
        {/* Hip turn & knee bend (Deep Emerald) */}
        <g style={{ color: "#245943", ...GLOW }}>
          <line
            x1="37"
            y1="74"
            x2="65"
            y2="74"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            transform={`rotate(${frame.hipTurnDeg / 4} 51 74)`}
          />
          <polyline
            points="43,79 29,117 24,149"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="29" cy="117" r="2" fill="currentColor" />
        </g>
      </svg>

      {/* Floating holographic-style callout tags */}
      <figcaption className="absolute left-2.5 top-2.5 flex flex-col gap-1 font-mono text-[10.5px] leading-tight text-[#F4F4F2]">
        <span className="inline-flex items-center gap-1.5 rounded-md border border-[#E06D44]/35 bg-[#111315]/80 px-2 py-0.5 backdrop-blur-xs">
          <span className="size-1.5 rounded-full bg-[#E06D44]" aria-hidden />
          Shoulders {frame.shoulderTurnDeg}°
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-md border border-[#245943]/60 bg-[#111315]/80 px-2 py-0.5 backdrop-blur-xs">
          <span className="size-1.5 rounded-full bg-[#245943]" aria-hidden />
          Hips {frame.hipTurnDeg}°
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#111315]/80 px-2 py-0.5 backdrop-blur-xs">
          Knee {frame.kneeBendDeg}°
        </span>
        {frame.contactHeightIn !== null && (
          <span className="inline-flex items-center gap-1.5 rounded-md border border-[#E06D44]/35 bg-[#111315]/80 px-2 py-0.5 text-[#E06D44] backdrop-blur-xs">
            Contact {frame.contactHeightIn} in
          </span>
        )}
        {frame.racketSpeedMph !== null && (
          <span className="inline-flex items-center gap-1.5 rounded-md border border-[#E06D44]/35 bg-[#111315]/80 px-2 py-0.5 text-[#E06D44] backdrop-blur-xs">
            Racket {frame.racketSpeedMph} mph
          </span>
        )}
      </figcaption>

      <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5 rounded-full border border-white/12 bg-[#111315]/85 px-2.5 py-0.5 text-[11px] font-medium text-[#F4F4F2] backdrop-blur-xs">
        <span className={`size-1.5 rounded-full ${isIdeal ? "bg-[#245943]" : "bg-[#E06D44]"}`} aria-hidden />
        {label}
      </div>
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
        <Figure frame={clip.frames[nearest]} t={t} duration={clip.durationSeconds} label="You" />
        <Figure frame={clip.ideal[nearest]} t={t} duration={clip.durationSeconds} label="Ideal form" isIdeal />
      </div>
      <div className="mt-4 rounded-xl border border-ink/10 bg-surface/70 p-3.5 dark:border-accent/35 dark:bg-bg/60">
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
