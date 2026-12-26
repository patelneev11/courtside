import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BadgeCheck, MapPin } from "lucide-react";
import { DAY_NAMES } from "@courtside/shared";
import { getPublicCoach } from "@/lib/public";
import { formatTime, formatUsd } from "@/lib/format";
import { Empty, Locked, Panel } from "@/components/ui";

export async function generateMetadata({ params }: PageProps<"/coaches/[id]">): Promise<Metadata> {
  const { id } = await params;
  const coach = await getPublicCoach(id);
  if (!coach) return { title: "Coach not found · Courtside" };
  return {
    title: `${coach.displayName}, tennis coach in ${coach.city} · Courtside`,
    description: coach.bio.slice(0, 160) || `Tennis lessons and classes with ${coach.displayName} in ${coach.city}.`,
  };
}

export default async function PublicCoachPage({ params }: PageProps<"/coaches/[id]">) {
  const { id } = await params;
  const coach = await getPublicCoach(id);
  if (!coach) notFound();
  const firstName = coach.displayName.split(" ")[0];

  return (
    <div className="flex flex-col gap-4">
      <section className="panel">
        <div className="flex flex-wrap items-center gap-4">
          <span aria-hidden className="flex size-14 shrink-0 items-center justify-center rounded-full bg-accent text-lg font-semibold text-white">
            {coach.displayName.split(" ").map((w) => w[0]).slice(0, 2).join("")}
          </span>
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight break-words">{coach.displayName}</h1>
            <p className="flex items-center gap-1 text-sm text-muted"><MapPin size={14} strokeWidth={1.5} aria-hidden /> {coach.city}</p>
          </div>
          <p className="ml-auto font-mono text-lg font-semibold">{formatUsd(coach.hourlyRateCents)}<span className="text-sm font-normal text-muted">/hr</span></p>
        </div>
        {coach.certifications.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-2" aria-label="Certifications">
            {coach.certifications.map((c) => (
              <li key={c.body} className="chip pointer-events-none">
                <BadgeCheck size={14} strokeWidth={1.5} className="text-accent dark:text-primary" aria-hidden /> {c.body}{c.detail ? ` · ${c.detail}` : ""}
              </li>
            ))}
          </ul>
        )}
        {coach.bio && <p className="mt-4 whitespace-pre-line break-words">{coach.bio}</p>}
        {coach.playingBackground && (
          <div className="mt-4">
            <h2 className="eyebrow mb-1">Playing background</h2>
            <p className="whitespace-pre-line break-words text-sm">{coach.playingBackground}</p>
          </div>
        )}
        {!coach.bio && !coach.playingBackground && (
          <div className="mt-4">
            <Empty>{firstName} hasn’t added a bio yet.</Empty>
          </div>
        )}
      </section>

      <Panel title="Classes">
        {coach.classes.length === 0 ? (
          <Empty>No group classes right now.</Empty>
        ) : (
          <ul className="flex flex-col gap-3">
            {coach.classes.map((c) => (
              <li key={c.id} className="flex items-start justify-between gap-3 rounded-xl bg-surface p-4">
                <div className="min-w-0 break-words">
                  <h3 className="font-medium">{c.name}</h3>
                  <p className="text-sm text-muted">
                    {c.daysOfWeek.map((d) => DAY_NAMES[d]).join(", ")} · {formatTime(c.startTime)} · {c.location}
                  </p>
                  {c.description && <p className="mt-1 text-sm">{c.description}</p>}
                </div>
                <p className="font-mono text-sm">{formatUsd(c.pricePerSessionCents)}</p>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Book a lesson">
        <Locked href={`/login?next=${encodeURIComponent(`/book/coach/${id}`)}`} cta="Sign in to book">
          Booking {firstName} needs a Courtside account. Every plan can book, including the free one.
        </Locked>
      </Panel>
    </div>
  );
}
