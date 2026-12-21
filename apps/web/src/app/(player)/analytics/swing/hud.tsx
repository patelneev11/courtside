"use client";

import { useState } from "react";
import type { SwingClip, SwingFrame } from "@/lib/sample/analytics";
import { PlayerSilhouette } from "@/components/silhouette";

// The HUD backdrop is dark in both modes, so green uses the Night Session Deep Emerald (#245943).
const GLOW = { filter: "drop-shadow(0 0 3px currentColor)" };

/** One figure with tracking lines (shoulders, hips, knee) and the swing path, plus angle callouts. */
function Figure({ frame, t, duration, label }: { frame: SwingFrame; t: number; duration: number; label: string }) {
  const progress = t / duration;
  // Racket head position along a low-to-high swing path.
  const px = 20 + progress * 70;
  const py = 120 - Math.sin(progress * Math.PI) * 40 - progress * 50;
  return (
    <figure className="relative aspect-[5/6] overflow-hidden rounded-xl bg-ink/90 dark:bg-black/60">
      <PlayerSilhouette label={label} className="absolute inset-x-0 bottom-0 mx-auto h-[85%] fill-current text-white/15" />
      <svg viewBox="0 0 100 160" className="absolute inset-x-0 bottom-0 mx-auto h-[85%]" aria-hidden>
        <path d="M20 120 Q50 110 90 30" fill="none" className="stroke-primary/40" strokeWidth="1" strokeDasharray="2 2" />
        <g className="text-primary" style={GLOW}>
          <line x1="38" y1="34" x2="66" y2="34" stroke="currentColor" strokeWidth="1.5" transform={`rotate(${frame.shoulderTurnDeg / 4} 52 34)`} />
          <circle cx={px} cy={py} r="3" fill="currentColor" />
        </g>
        <g className="text-[#245943]" style={GLOW}>
          <line x1="38" y1="74" x2="64" y2="74" stroke="currentColor" strokeWidth="1.5" transform={`rotate(${frame.hipTurnDeg / 4} 51 74)`} />
          <polyline points="44,80 30,118 26,148" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </g>
      </svg>
      <figcaption className="absolute left-2 top-2 flex flex-col gap-1 font-mono text-[11px] text-white">
        <span className="rounded bg-black/50 px-1.5 py-0.5"><span className="text-primary">●</span> Shoulders {frame.shoulderTurnDeg}°</span>
        <span className="rounded bg-black/50 px-1.5 py-0.5"><span className="text-[#245943]">●</span> Hips {frame.hipTurnDeg}°</span>
        <span className="rounded bg-black/50 px-1.5 py-0.5">Knee {frame.kneeBendDeg}°</span>
        {frame.contactHeightIn !== null && <span className="rounded bg-black/50 px-1.5 py-0.5">Contact {frame.contactHeightIn} in</span>}
        {frame.racketSpeedMph !== null && <span className="rounded bg-black/50 px-1.5 py-0.5">Racket {frame.racketSpeedMph} mph</span>}
      </figcaption>
      <p className="absolute bottom-2 right-2 rounded bg-black/50 px-1.5 py-0.5 text-[11px] text-white">{label}</p>
    </figure>
  );
}

export function SwingHud({ clip }: { clip: SwingClip }) {
  const [t, setT] = useState(clip.frames[0].atSeconds);
  const nearest = clip.frames.reduce((best, f, i) => (Math.abs(f.atSeconds - t) < Math.abs(clip.frames[best].atSeconds - t) ? i : best), 0);
  const snap = () => setT(clip.frames[nearest].atSeconds);

  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Figure frame={clip.frames[nearest]} t={t} duration={clip.durationSeconds} label="You" />
        <Figure frame={clip.ideal[nearest]} t={t} duration={clip.durationSeconds} label="Ideal form" />
      </div>
      <div className="mt-4">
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
          className="w-full accent-primary"
          aria-valuetext={`${t.toFixed(2)} seconds, ${clip.frames[nearest].phase}`}
        />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {clip.frames.map((f, i) => (
            <button key={f.phase} type="button" onClick={() => setT(f.atSeconds)} aria-pressed={i === nearest} className="chip">
              {f.phase}
            </button>
          ))}
          <span className="ml-auto font-mono text-sm text-muted">{t.toFixed(2)} s</span>
        </div>
      </div>
    </div>
  );
}
