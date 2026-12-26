// Sleek filled athletic tennis silhouette (zero stick figures), drawn in a 140 x 180 viewBox.

/** Iconic athletic tennis player in dynamic forward-leaning forehand drive. */
export function PlayerSilhouette({
  className = "fill-current text-primary",
  label,
}: {
  className?: string;
  label: string;
}) {
  return (
    <svg viewBox="0 0 140 180" role="img" aria-label={label} className={className}>
      {/* Athletic head leaning into the shot */}
      <circle cx="67" cy="25" r="8.8" />
      {/* Dynamic single-path filled athletic form: forward-leaning torso, balance arm, sweeping hitting arm, coiled legs & court shoes */}
      <path d="M62 34 C65 33 69.5 33.5 72 35 L73.5 39 C79.5 40.5 84.5 44 87.5 49 L97.5 57.5 C101.5 60.5 106 58 111 49.5 L115 52.5 C108.5 64 101 67.5 93.5 63 L81 55 L74.5 81 C78.5 91.5 84 101.5 90.5 111 C95 117.5 98 126.5 99.5 137 L103 151.5 L109.5 153 C111.5 153.5 111.5 156.5 109.5 157.5 L97 159 C94.5 159.5 93 157.5 92.5 155 L88 138 C86 130.5 83 123 78.5 117 C73 110 68 103 63.5 95 C60 95.5 57 95 54 94 C47 104 41.5 113.5 37.5 123 C35.5 128 36 135 37 143.5 L38 156 L45.5 158.5 C47.5 159 47.5 162 45 162.5 L30.5 162.5 C28 162.5 26.5 160.5 26.5 158 L26 142 C25.5 131.5 26.5 123 30 115.5 C34.5 106 41 95.5 47 84.5 C49 77 51 67 52.5 56 L36.5 67.5 C31.5 70.5 26.5 69.5 24 66.5 C22 64 23 61 26 59.5 L44.5 46.5 C49.5 42.5 55.5 39.5 61 38 Z" />
      {/* Racket handle & V-throat */}
      <path d="M111.5 49 L118.5 35 L121.5 36.5 L114.5 50.5 Z" />
      <path
        d="M118.5 35.5 L119 26.5 M121.2 36.8 L128 30.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        fill="none"
      />
      {/* Oval tennis racket head */}
      <ellipse
        cx="125.5"
        cy="20.5"
        rx="7.8"
        ry="12.2"
        transform="rotate(24 125.5 20.5)"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.3"
      />
    </svg>
  );
}
