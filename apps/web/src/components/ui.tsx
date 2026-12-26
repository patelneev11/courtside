import type { ReactNode } from "react";

export function PageHeader({ eyebrow, title, children }: { eyebrow?: string; title: string; children?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      </div>
      {children}
    </header>
  );
}

/** Marks a screen or panel whose data is still sample data (no backend yet). */
export function SampleTag() {
  return (
    <span title="Sample data until the backend is connected" className="rounded-full border border-dashed border-ink/30 px-2 py-0.5 text-[11px] font-medium text-muted">
      Sample data
    </span>
  );
}

export function Panel({
  title,
  action,
  children,
  className = "",
  sample = false,
}: {
  title?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  sample?: boolean;
}) {
  return (
    <section className={`panel ${className}`}>
      {(title || action || sample) && (
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {title && <h2 className="font-semibold">{title}</h2>}
            {sample && <SampleTag />}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-xl bg-surface px-4 py-6 text-center text-sm text-muted">{children}</div>;
}

export function PageSkeleton() {
  return (
    <div className="animate-pulse" aria-busy="true" aria-label="Loading">
      <div className="mb-6 h-8 w-48 rounded-lg bg-surface" />
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="h-28 rounded-2xl bg-surface" />
        <div className="h-28 rounded-2xl bg-surface" />
        <div className="h-28 rounded-2xl bg-surface" />
      </div>
      <div className="mt-4 h-64 rounded-2xl bg-surface" />
    </div>
  );
}

/** Horizontal progress bar. */
export function Meter({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = Math.min(100, Math.round((value / max) * 100));
  return (
    <div role="meter" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max} className="h-2 rounded-full bg-surface">
      <div className="h-2 rounded-full bg-primary" style={{ width: `${pct}%` }} />
    </div>
  );
}

/** A row of section links styled as chips (Klaviyo-style sub-navigation). */
export function SubNav({ items, current }: { items: { href: string; label: string }[]; current: string }) {
  return (
    <nav className="-mx-1 mb-6 flex gap-2 overflow-x-auto px-1 pb-1" aria-label="Sections">
      {items.map((i) => (
        <a key={i.href} href={i.href} aria-current={i.href === current ? "page" : undefined} className="chip shrink-0">
          {i.label}
        </a>
      ))}
    </nav>
  );
}

/** Lock card for features above the player's tier. */
export function Locked({ children, href = "/profile/membership", cta = "See plans" }: { children: ReactNode; href?: string; cta?: string }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-xl bg-surface p-4">
      <p className="text-sm text-muted">{children}</p>
      <a href={href} className="btn-quiet text-sm">{cta}</a>
    </div>
  );
}
