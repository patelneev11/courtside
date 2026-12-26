// Sleek filled athletic tennis silhouettes (zero stick figures), drawn in a 100 x 160 box.

/** A filled athletic player in dynamic forehand coil / contact stance. */
export function PlayerSilhouette({
  className = "fill-current text-primary",
  label,
}: {
  className?: string;
  label: string;
}) {
  return (
    <svg viewBox="0 0 100 160" role="img" aria-label={label} className={className}>
      {/* Head */}
      <circle cx="51" cy="20" r="8.5" />
      {/* Neck + athletic torso with coiled shoulder line */}
      <path d="M47 28 L56 28 L57 32 C64 33 69 37 69 44 L66 72 C64 78 59 81 51 81 C43 81 38 78 36 71 L35 45 C35 37 40 33 47 32 Z" />
      {/* Racket arm extended into kinetic swing path */}
      <path d="M64 37 C72 41 79 40 85 30 L90 34 C83 47 73 50 63 47 Z" />
      {/* Racket throat + head */}
      <path d="M87 31 L93 15 L96 16 L90 33 Z" />
      <ellipse
        cx="96"
        cy="9.5"
        rx="4.6"
        ry="7.5"
        transform="rotate(20 96 9.5)"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
      {/* Balance arm */}
      <path d="M38 39 C30 47 26 57 27 67 L33 67 C33 59 36 52 42 46 Z" />
      {/* Lead leg (athletic bend) */}
      <path d="M39 76 C33 95 27 112 22 125 L17 151 L26 151 L31 127 C39 112 46 96 49 80 Z" />
      {/* Trail leg (loading drive) */}
      <path d="M55 78 C62 96 66 113 70 126 L77 151 L86 149 L78 122 C74 105 69 89 65 76 Z" />
    </svg>
  );
}
