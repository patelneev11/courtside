// Filled athletic silhouettes (no stick figures), side view, drawn in a 100 x 160 box.

/** A player at the ready / mid-swing, used for playstyle badges. */
export function PlayerSilhouette({ className = "fill-current text-primary", label }: { className?: string; label: string }) {
  return (
    <svg viewBox="0 0 100 160" role="img" aria-label={label} className={className}>
      <circle cx="52" cy="18" r="10" />
      <path d="M40 32 Q52 28 64 33 L70 70 Q62 78 50 78 Q40 78 36 70 Z" />
      <path d="M64 36 Q80 44 88 30 L93 33 Q84 54 66 50 Z" />
      <path d="M91 30 L98 6 L101 7 L95 32 Z" />
      <ellipse cx="98" cy="4" rx="5" ry="7" transform="rotate(20 98 4)" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M40 36 Q28 50 30 66 L36 66 Q36 54 44 44 Z" />
      <path d="M38 74 Q30 100 22 120 L18 150 L28 150 L32 124 Q44 102 48 80 Z" />
      <path d="M56 78 Q66 104 68 124 L76 150 L86 148 L78 122 Q74 98 66 74 Z" />
    </svg>
  );
}
