import type { ReactNode } from "react";
import { Lock } from "lucide-react";

export function PageHeader({ eyebrow, title, children }: { eyebrow?: string; title: string; children?: ReactNode }) {
  return (
    <header className="mb-7 flex flex-wrap items-end justify-between gap-4 border-b border-ink/8 pb-5 dark:border-accent/30">
      <div className="min-w-0">
        {eyebrow && (
          <p className="eyebrow mb-1.5 flex items-center gap-2">
            <span className="inline-block size-1.5 rounded-full bg-primary" aria-hidden />
            {eyebrow}
          </p>
        )}
        <h1 className="text-2xl font-semibold tracking-[-0.025em] text-accent sm:text-3xl dark:text-ink">
          {title}
        </h1>
      </div>
      {children}
    </header>
  );
}

/** Marks a screen or panel whose data is still sample data (no backend yet). */
export function SampleTag() {
  return (
    <span
      title="Sample data until the backend is connected"
      className="rounded-full border border-dashed border-ink/25 bg-surface/60 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-muted dark:border-accent/45"
    >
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
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {title && (
              <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-accent dark:text-ink">
                {title}
              </h2>
            )}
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
  return (
    <div className="rounded-xl border border-dashed border-ink/12 bg-surface/70 px-4 py-7 text-center text-sm text-muted dark:border-accent/35 dark:bg-bg/50">
      {children}
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div className="animate-pulse" aria-busy="true" aria-label="Loading">
      <div className="mb-7 border-b border-ink/8 pb-5 dark:border-accent/30">
        <div className="mb-2 h-3 w-28 rounded bg-surface" />
        <div className="h-8 w-56 rounded-lg bg-surface" />
      </div>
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
    <div
      role="meter"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
      className="h-2 overflow-hidden rounded-full bg-surface dark:bg-bg"
    >
      <div
        className="h-full rounded-full bg-primary transition-all duration-300"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

/** A row of section links styled as chips. */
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
export function Locked({ children, href = "/profile/membership" }: { children: ReactNode; href?: string }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-xl border border-ink/10 bg-surface/80 p-5 dark:border-accent/35 dark:bg-bg/60">
      <span className="inline-flex size-8 items-center justify-center rounded-lg bg-primary/12 text-primary">
        <Lock size={15} strokeWidth={1.5} aria-hidden />
      </span>
      <p className="text-sm leading-relaxed text-muted">{children}</p>
      <a href={href} className="btn-quiet text-xs">
        See plans
      </a>
    </div>
  );
}
