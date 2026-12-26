import Link from "next/link";

/** Minimalist geometric Roland-Garros court mark (baseline, service box, clay dot). */
export function CourtMark({ size = 24, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden
      className={className}
    >
      <rect x="2" y="2" width="24" height="24" rx="6" className="fill-accent" />
      <rect x="6.5" y="5.5" width="15" height="17" rx="1" stroke="#F9F9F7" strokeWidth="1.25" strokeOpacity="0.9" />
      <line x1="6.5" y1="14" x2="21.5" y2="14" stroke="#F9F9F7" strokeWidth="1.25" />
      <line x1="14" y1="9.5" x2="14" y2="18.5" stroke="#F9F9F7" strokeWidth="1" strokeOpacity="0.7" />
      <line x1="6.5" y1="9.5" x2="21.5" y2="9.5" stroke="#F9F9F7" strokeWidth="1" strokeOpacity="0.7" />
      <line x1="6.5" y1="18.5" x2="21.5" y2="18.5" stroke="#F9F9F7" strokeWidth="1" strokeOpacity="0.7" />
      <circle cx="18.5" cy="11.5" r="2.2" className="fill-primary" />
    </svg>
  );
}

export function BrandLink({
  href = "/",
  subtitle,
  className = "",
}: {
  href?: string;
  subtitle?: string;
  className?: string;
}) {
  return (
    <Link href={href} className={`inline-flex items-center gap-2.5 group ${className}`}>
      <CourtMark size={26} className="shrink-0 transition-transform duration-200 group-hover:scale-105" />
      <span className="flex items-baseline gap-1.5">
        <span className="text-[17px] font-semibold tracking-[-0.02em] text-accent dark:text-ink">
          Courtside
        </span>
        {subtitle && <span className="text-sm font-normal text-muted">{subtitle}</span>}
      </span>
    </Link>
  );
}
