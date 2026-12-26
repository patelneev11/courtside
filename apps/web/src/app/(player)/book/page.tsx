import Link from "next/link";
import { BadgeCheck, MapPin } from "lucide-react";
import { requirePlayer } from "@/lib/dal";
import { nearbyCoaches } from "@/lib/coaches";
import { formatUsd } from "@/lib/format";
import { Empty, PageHeader, Panel, SubNav } from "@/components/ui";
import { BOOK_SECTIONS } from "./nav";
import { JoinClassForm } from "./join-class-form";

export default async function BookPage() {
  const { profile } = await requirePlayer();
  const coaches = await nearbyCoaches(profile.userId);

  return (
    <>
      <PageHeader eyebrow="Book" title="Lessons & classes" />
      <SubNav items={BOOK_SECTIONS} current="/book" />
      <div className="grid gap-4 md:grid-cols-3">
        <Panel title={`Coaches within ${profile.radiusMiles} mi`} className="md:col-span-2">
          {coaches.length === 0 ? (
            <Empty>No coaches near {profile.homeLocation} yet. Try a bigger radius in Profile.</Empty>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2 md:grid-cols-1 xl:grid-cols-2">
              {coaches.map((c) => (
                <li key={c.userId}>
                  <Link href={`/book/coach/${c.userId}`} className="flex h-full flex-col gap-2 rounded-2xl border border-ink/10 p-4 transition hover:border-primary">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <span className="flex size-10 items-center justify-center rounded-full bg-accent text-sm font-semibold text-white">
                          {c.displayName.split(" ").map((w) => w[0]).slice(0, 2).join("")}
                        </span>
                        <span>
                          <span className="block font-medium">{c.displayName}</span>
                          <span className="flex items-center gap-1 text-xs text-muted">
                            <MapPin size={12} strokeWidth={1.5} aria-hidden />
                            {c.city}
                            {c.miles !== null && <span className="font-mono"> · {c.miles.toFixed(1)} mi</span>}
                          </span>
                        </span>
                      </div>
                      <span className="font-mono text-sm font-semibold">{formatUsd(c.hourlyRateCents)}/hr</span>
                    </div>
                    {c.bio && <p className="line-clamp-2 text-sm text-muted">{c.bio}</p>}
                    {c.certifications.length > 0 && (
                      <p className="mt-auto flex flex-wrap gap-1.5">
                        {c.certifications.map((x) => (
                          <span key={x.body} className="inline-flex items-center gap-1 text-xs font-medium text-accent dark:text-ink">
                            <BadgeCheck size={14} strokeWidth={1.5} aria-hidden /> {x.body}
                          </span>
                        ))}
                      </p>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <div className="flex flex-col gap-4">
          <Panel title="Join a class">
            <p className="mb-3 text-sm text-muted">Got a class code from your coach? Enter it to see sessions and book.</p>
            <JoinClassForm />
          </Panel>
        </div>
      </div>
    </>
  );
}
