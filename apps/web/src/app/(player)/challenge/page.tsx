import Link from "next/link";
import { ChevronRight, MapPin } from "lucide-react";
import { requirePlayer } from "@/lib/dal";
import { formatDate } from "@/lib/format";
import { getLadders, getMatchSuggestions, getStravaChallenge } from "@/lib/sample/challenge";
import { Empty, Meter, PageHeader, Panel } from "@/components/ui";
import { StubForm } from "@/components/stub-form";
import { requestMatch } from "../todo-actions";
import { Move } from "./move";

export default async function ChallengePage() {
  const { profile } = await requirePlayer();
  const [strava, matches, ladders] = await Promise.all([
    getStravaChallenge(profile.userId),
    getMatchSuggestions(profile.userId),
    getLadders(profile.userId),
  ]);
  const city = ladders[0];
  const me = city?.rows.findIndex((r) => r.isYou) ?? -1;
  const around = city?.rows.slice(Math.max(0, me - 2), me + 3) ?? [];

  return (
    <>
      <PageHeader eyebrow="Challenge" title="Compete & connect" />
      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Strava Challenge" sample className="xl:col-span-2">
          <ul className="grid gap-4 sm:grid-cols-3">
            {strava.milestones.map((m) => (
              <li key={m.id}>
                <p className="text-sm text-muted">{m.label}</p>
                <p className="metric my-1">{m.current.toLocaleString()}<span className="text-sm font-normal text-muted"> / {m.goal.toLocaleString()} {m.unit}</span></p>
                <Meter value={m.current} max={m.goal} label={m.label} />
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-muted">
            You’re <span className="font-mono text-ink">#{strava.communityRank}</span> of <span className="font-mono">{strava.communitySize}</span> players in your area this month.
          </p>
          {strava.recent.length === 0 ? (
            <div className="mt-3"><Empty>No activities logged yet.</Empty></div>
          ) : (
            <ul className="mt-3 flex flex-col divide-y divide-ink/10 text-sm">
              {strava.recent.map((a) => (
                <li key={a.id} className="flex flex-wrap justify-between gap-2 py-2">
                  <span>{a.title} <span className="text-muted">· {formatDate(a.date)}</span></span>
                  <span className="font-mono text-muted">{a.minutes} min · {a.miles} mi · {a.kcal} kcal</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Ladder" sample action={<Link href="/challenge/ladder" className="flex items-center text-sm text-muted hover:text-ink">Full ladder <ChevronRight size={16} strokeWidth={1.5} aria-hidden /></Link>}>
          {!city ? (
            <Empty>No ladders near you yet.</Empty>
          ) : (
            <>
              <p className="mb-2 text-xs text-muted">{city.name}</p>
              <ol className="flex flex-col">
                {around.map((r) => (
                  <li key={r.playerId} className={`grid grid-cols-[2rem_1fr_3rem_2rem] items-center gap-2 rounded-lg px-2 py-2 text-sm ${r.isYou ? "bg-surface font-medium" : ""}`}>
                    <span className="font-mono text-muted">{r.rank}</span>
                    <span className="truncate">{r.name}</span>
                    <span className="text-right font-mono">{r.utr.toFixed(2)}</span>
                    <Move move={r.move} />
                  </li>
                ))}
              </ol>
            </>
          )}
        </Panel>

        <Panel title="Matchmaking" sample className="xl:col-span-3">
          <p className="mb-3 text-sm text-muted">Players near you with a similar UTR and open court time.</p>
          {matches.length === 0 ? (
            <Empty>No match suggestions right now.</Empty>
          ) : (
            <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {matches.map((m) => (
                <li key={m.id} className="flex flex-col gap-2 rounded-xl bg-surface p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium">{m.name}</p>
                      <p className="text-xs text-muted">{m.plays}</p>
                    </div>
                    <span className="text-right">
                      <span className="block font-mono font-semibold">{m.utr.toFixed(2)}</span>
                      <span className="text-[11px] text-muted">UTR</span>
                    </span>
                  </div>
                  <p className="flex items-center gap-1 text-xs text-muted"><MapPin size={12} strokeWidth={1.5} aria-hidden />{m.miles} mi away</p>
                  <p className="text-sm">{m.reason}</p>
                  <StubForm action={requestMatch} className="mt-auto">
                    <input type="hidden" name="playerId" value={m.id} />
                    <label htmlFor={`time-${m.id}`} className="sr-only">Time</label>
                    <div className="flex gap-2">
                      <select id={`time-${m.id}`} name="time" className="input flex-1 text-sm">
                        {m.openTimes.map((t) => <option key={t}>{t}</option>)}
                      </select>
                      <button type="submit" className="btn text-sm">Invite</button>
                    </div>
                  </StubForm>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
