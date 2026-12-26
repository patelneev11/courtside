"use client";

import { useState } from "react";
import type { SwingClip, SwingFrame } from "@/lib/sample/analytics";
import { PlayerSilhouette } from "@/components/silhouette";

// Midnight Court Charcoal backdrop with Illuminated Clay Orange (#E06D44) and Deep Emerald (#245943) telemetry.
const GLOW = { filter: "drop-shadow(0 0 4px currentColor)" };

function Figure({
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
  const progress = t / duration;
  // Racket-head trajectory along the forehand low-to-high arc in the 140 x 180 silhouette frame.
  const px = 30 + progress * 94;
  const py = 128 - Math.sin(progress * Math.PI) * 34 - progress * 96;

  return (
    <figure className="flex flex-col overflow-hidden rounded-2xl border border-[#245943]/55 bg-[#111315]">
      <div className="relative aspect-[5/5.4] overflow-hidden">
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

        {/* Minimal corner label */}
        <div className="absolute left-3 top-3 z-10 flex items-center gap-1.5 rounded-full border border-white/10 bg-[#111315]/80 px-2.5 py-0.5 text-[11px] font-medium text-[#F4F4F2] backdrop-blur-xs">
          <span className={`size-1.5 rounded-full ${isIdeal ? "bg-[#245943]" : "bg-[#E06D44]"}`} aria-hidden />
          {label}
        </div>

        {/* Sleek filled athletic silhouette */}
        <PlayerSilhouette
          label={label}
          className={`absolute inset-x-0 bottom-0 mx-auto h-[88%] fill-current ${
            isIdeal ? "text-[#245943]/55" : "text-[#F4F4F2]/22"
          }`}
        />

        {/* Aligned kinetic tracking overlay (140 x 180 matching PlayerSilhouette) */}
        <svg viewBox="0 0 140 180" className="absolute inset-x-0 bottom-0 mx-auto h-[88%]" aria-hidden>
          <path
            d="M30 128 Q78 106 124 20"
            fill="none"
            stroke="#E06D44"
            strokeOpacity="0.45"
            strokeWidth="1.2"
            strokeDasharray="3 2.5"
          />
          {/* Shoulder axis & moving contact marker */}
          <g style={{ color: "#E06D44", ...GLOW }}>
            <line
              x1="50"
              y1="45"
              x2="85"
              y2="46"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              transform={`rotate(${frame.shoulderTurnDeg / 5} 67 45)`}
            />
            <circle cx="50" cy="45" r="1.8" fill="currentColor" transform={`rotate(${frame.shoulderTurnDeg / 5} 67 45)`} />
            <circle cx="85" cy="46" r="1.8" fill="currentColor" transform={`rotate(${frame.shoulderTurnDeg / 5} 67 45)`} />
            <circle cx={px} cy={py} r="3.4" fill="currentColor" />
            <circle cx={px} cy={py} r="7" fill="none" stroke="currentColor" strokeWidth="0.8" strokeOpacity="0.5" />
          </g>
          {/* Hip axis & bent lead-knee flexion */}
          <g style={{ color: "#245943", ...GLOW }}>
            <line
              x1="47"
              y1="85"
              x2="75"
              y2="85"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              transform={`rotate(${frame.hipTurnDeg / 5} 61 85)`}
            />
            <polyline
              points="54,88 33,122 33,157"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="33" cy="122" r="2.2" fill="currentColor" />
          </g>
        </svg>
      </div>

      {/* Clean monospace telemetry bar — never crowds the silhouette */}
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
        <Figure frame={clip.frames[nearest]} t={t} duration={clip.durationSeconds} label="You" />
        <Figure frame={clip.ideal[nearest]} t={t} duration={clip.durationSeconds} label="Ideal form" isIdeal />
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
