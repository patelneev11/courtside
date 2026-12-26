import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { ChevronRight, Trash2 } from "lucide-react";
import { PLAYER_TIERS, todayIn } from "@courtside/shared";
import { db } from "@/db";
import { bagRackets } from "@/db/schema";
import { requirePlayer } from "@/lib/dal";
import { formatDate } from "@/lib/format";
import { Empty, PageHeader, Panel } from "@/components/ui";
import { deleteRacket } from "../actions";
import { PlayerCardForm } from "../player-card-form";
import { RacketForm } from "./racket-form";

/** Strings lose tension over time; a common rule of thumb is to restring about every 3 months. */
const RESTRING_DAYS = 90;

export default async function ProfilePage() {
  const { profile } = await requirePlayer();
  const bag = await db.query.bagRackets.findMany({ where: eq(bagRackets.playerId, profile.userId), orderBy: [asc(bagRackets.createdAt)] });
  const today = Date.parse(todayIn(profile.timezone));

  return (
    <>
      <PageHeader eyebrow="Profile" title="Your Player Card" />
      <div className="grid gap-4 md:grid-cols-5">
        <Panel title="Player Card & skill rating" className="md:col-span-3">
          <PlayerCardForm
            profile={{
              displayName: profile.displayName,
              utr: profile.utr,
              dominantHand: profile.dominantHand,
              backhand: profile.backhand,
              preferredSurface: profile.preferredSurface,
              homeLocation: profile.homeLocation,
              radiusMiles: profile.radiusMiles,
              timezone: profile.timezone,
            }}
          />
        </Panel>
        <div className="flex min-w-0 flex-col gap-4 md:col-span-2">
          <Link href="/profile/membership" className="panel flex items-center justify-between transition hover:border-primary">
            <span>
              <span className="eyebrow block">Membership & billing</span>
              <span className="font-semibold">{PLAYER_TIERS[profile.tier].name}</span>
              {profile.subscriptionStatus === "trialing" && profile.trialEndsAt && (
                <span className="block text-sm text-muted">Free trial until {formatDate(profile.trialEndsAt.toISOString().slice(0, 10))}</span>
              )}
            </span>
            <ChevronRight size={18} strokeWidth={1.5} className="text-muted" aria-hidden />
          </Link>
          <Link href="/profile/connections" className="panel flex items-center justify-between transition hover:border-primary">
            <span>
              <span className="eyebrow block">Connected apps & hardware</span>
              <span className="text-sm text-muted">Strava, wearables, calendars, alerts</span>
            </span>
            <ChevronRight size={18} strokeWidth={1.5} className="text-muted" aria-hidden />
          </Link>

          <Panel title="Virtual tennis bag">
            {bag.length === 0 ? (
              <Empty>Add your rackets and string setups. Your AI Coach uses them for gear advice.</Empty>
            ) : (
              <ul className="flex flex-col gap-2">
                {bag.map((r) => {
                  const due = r.strungOn !== null && (today - Date.parse(r.strungOn)) / 86_400_000 >= RESTRING_DAYS;
                  return (
                    <li key={r.id} className="flex items-start justify-between gap-3 rounded-xl bg-surface p-3">
                      <div>
                        <p className="font-medium">{r.racket}</p>
                        <p className="text-sm text-muted">
                          {r.strings || "Strings not set"}
                          {(r.mainsLbs || r.crossesLbs) && <span className="font-mono"> · {r.mainsLbs ?? "?"}/{r.crossesLbs ?? "?"} lbs</span>}
                        </p>
                        {r.strungOn && (
                          <p className={`text-xs ${due ? "font-medium text-primary" : "text-muted"}`}>
                            Strung {formatDate(r.strungOn)}{due ? " · time to restring" : ""}
                          </p>
                        )}
                      </div>
                      <form action={deleteRacket}>
                        <input type="hidden" name="id" value={r.id} />
                        <button type="submit" aria-label={`Remove ${r.racket}`} className="rounded-lg p-1.5 text-muted hover:text-primary">
                          <Trash2 size={16} strokeWidth={1.5} aria-hidden />
                        </button>
                      </form>
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="mt-4 border-t border-ink/10 pt-4"><RacketForm /></div>
          </Panel>
        </div>
      </div>
    </>
  );
}
