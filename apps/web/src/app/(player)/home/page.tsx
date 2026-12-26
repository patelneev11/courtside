import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";
import { CalendarClock, CloudRain, Dumbbell, Lock, RotateCcw, Target, Wind } from "lucide-react";
import { PLAYER_TIERS, addDays, todayIn } from "@courtside/shared";
import { db } from "@/db";
import { drills, workoutPlans } from "@/db/schema";
import { requirePlayer } from "@/lib/dal";
import { pastBookings, upcomingBookings, type UpcomingBooking } from "@/lib/coaches";
import { aiAnalysesThisMonth } from "@/lib/ai";
import { todayWeather } from "@/lib/weather";
import { indoorCourtsNear } from "@/lib/geo";
import { formatWhen } from "@/lib/format";
import { Empty, PageHeader, Panel } from "@/components/ui";
import { AiBar } from "../ai-bar";

function greeting(timezone: string) {
  const h = Number(new Intl.DateTimeFormat("en-US", { timeZone: timezone, hour: "numeric", hourCycle: "h23" }).format(new Date()));
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

const againHref = (b: UpcomingBooking) => (b.kind === "class" && b.joinCode ? `/book/class/${b.joinCode}` : `/book/coach/${b.coachId}`);

export default async function HomePage() {
  const { profile } = await requirePlayer();
  const tier = PLAYER_TIERS[profile.tier];
  const today = todayIn(profile.timezone);

  const [upcoming, past, used, openDrills, plan] = await Promise.all([
    upcomingBookings(profile.userId, 5),
    pastBookings(profile.userId, 10),
    aiAnalysesThisMonth(profile),
    db.query.drills.findMany({
      where: and(eq(drills.playerId, profile.userId), eq(drills.done, false)),
      orderBy: [desc(drills.createdAt)],
      limit: 3,
    }),
    db.query.workoutPlans.findFirst({ where: eq(workoutPlans.playerId, profile.userId), orderBy: [desc(workoutPlans.createdAt)] }),
  ]);

  // Book Again: one shortcut per coach/class, most recent first.
  const again = [...new Map(past.map((b) => [b.classId ?? `lesson-${b.coachId}`, b])).values()].slice(0, 3);
  const weekEnd = new Date(`${addDays(today, 7)}T00:00:00Z`);
  const thisWeek = upcoming.filter((b) => b.startsAt < weekEnd).length;
  const dayIndex = plan ? Math.round((Date.parse(today) - Date.parse(plan.startsOn)) / 86_400_000) : -1;
  const todaysWorkout = plan && dayIndex >= 0 && dayIndex < plan.plan.length ? plan.plan[dayIndex] : null;

  const weather =
    tier.weatherAlerts && profile.lat !== null && profile.lng !== null
      ? await todayWeather(profile.lat, profile.lng, profile.timezone)
      : null;
  const indoor = weather?.alerts.length ? await indoorCourtsNear(profile.lat!, profile.lng!) : [];

  return (
    <>
      <PageHeader eyebrow={new Intl.DateTimeFormat("en-US", { timeZone: profile.timezone, weekday: "long", month: "long", day: "numeric" }).format(new Date())} title={`${greeting(profile.timezone)}, ${profile.displayName.split(" ")[0]}`} />

      <div className="flex flex-col gap-4">
        <AiBar />

        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="panel relative overflow-hidden">
            <span className="absolute inset-x-0 top-0 h-0.5 bg-accent/40" aria-hidden />
            <p className="eyebrow">This week</p>
            <p className="metric mt-2">{thisWeek}</p>
            <p className="mt-0.5 text-xs text-muted">lessons &amp; classes</p>
          </div>
          <div className="panel relative overflow-hidden">
            <span className="absolute inset-x-0 top-0 h-0.5 bg-primary/60" aria-hidden />
            <p className="eyebrow">AI analyses</p>
            <p className="metric mt-2">{tier.aiAnalysesPerMonth === null ? "∞" : Math.max(0, tier.aiAnalysesPerMonth - used)}</p>
            <p className="mt-0.5 text-xs text-muted">{tier.aiAnalysesPerMonth === null ? "unlimited" : `left of ${tier.aiAnalysesPerMonth} this month`}</p>
          </div>
          <div className="panel relative overflow-hidden">
            <span className="absolute inset-x-0 top-0 h-0.5 bg-accent/40" aria-hidden />
            <p className="eyebrow">Drills to do</p>
            <p className="metric mt-2">{openDrills.length}</p>
            <p className="mt-0.5 text-xs text-muted">assigned</p>
          </div>
          <div className="panel relative overflow-hidden">
            <span className="absolute inset-x-0 top-0 h-0.5 bg-primary/60" aria-hidden />
            <p className="eyebrow">UTR</p>
            <p className="metric mt-2">{profile.utr?.toFixed(2) ?? "—"}</p>
            <p className="mt-0.5 text-xs text-muted">{profile.utr === null ? "add it in Profile" : "skill rating"}</p>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-5">
          <Panel title="Upcoming" className="lg:col-span-3" action={<span className="flex gap-4"><Link href="/messages" className="text-sm font-medium text-muted hover:text-ink">Messages</Link><Link href="/book" className="text-sm font-medium text-primary">Book</Link></span>}>
            {upcoming.length === 0 ? (
              <Empty>
                Nothing booked yet. <Link href="/book" className="font-medium text-primary">Find a coach or class</Link>
              </Empty>
            ) : (
              <ul className="-mx-3">
                {upcoming.map((b) => (
                  <li key={b.id} className="row-link">
                    <span className="flex items-center gap-3">
                      <CalendarClock size={18} strokeWidth={1.5} className="text-accent dark:text-primary" aria-hidden />
                      <span>
                        <span className="block font-medium">{b.title}</span>
                        <span className="block text-sm text-muted">
                          {formatWhen(b.startsAt, b.timezone)} · {b.durationMinutes} min{b.location ? ` · ${b.location}` : ""}
                        </span>
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {again.length > 0 && (
              <div className="mt-4 border-t border-ink/10 pt-4">
                <p className="eyebrow mb-2">Book again</p>
                <div className="flex flex-wrap gap-2">
                  {again.map((b) => (
                    <Link key={b.id} href={againHref(b)} className="chip">
                      <RotateCcw size={14} strokeWidth={1.5} aria-hidden /> {b.title}
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </Panel>

          <Panel title="Weather & courts" className="lg:col-span-2">
            {!tier.weatherAlerts ? (
              <div className="flex flex-col items-start gap-3">
                <Lock size={20} strokeWidth={1.5} className="text-muted" aria-hidden />
                <p className="text-sm text-muted">Rain and wind alerts, with nearby indoor courts, come with Masters and Grand Slam.</p>
                <Link href="/profile/membership" className="btn-quiet text-sm">See plans</Link>
              </div>
            ) : !weather ? (
              <Empty>Weather isn’t available right now.</Empty>
            ) : (
              <div className="flex flex-col gap-3">
                <div className="flex items-baseline gap-4">
                  <p className="metric">{weather.tempF}°</p>
                  <p className="text-sm text-muted">
                    <span className="font-mono">{weather.rainChance}%</span> rain · <span className="font-mono">{weather.windMph}</span> mph wind
                  </p>
                </div>
                {weather.alerts.length === 0 ? (
                  <p className="text-sm text-accent dark:text-ink">Good conditions for outdoor courts today.</p>
                ) : (
                  <>
                    {weather.alerts.map((a) => (
                      <p key={a.kind} className="flex items-center gap-2 rounded-xl bg-primary/10 px-3 py-2 text-sm font-medium text-primary">
                        {a.kind === "rain" ? <CloudRain size={16} strokeWidth={1.5} aria-hidden /> : <Wind size={16} strokeWidth={1.5} aria-hidden />}
                        {a.message}
                      </p>
                    ))}
                    {indoor.length > 0 && (
                      <div>
                        <p className="eyebrow mb-1">Play indoors nearby</p>
                        <ul className="-mx-3">
                          {indoor.map((p) => (
                            <li key={p.mapsUrl || p.name}>
                              <a href={p.mapsUrl} target="_blank" rel="noreferrer" className="row-link">
                                <span>
                                  <span className="block text-sm font-medium">{p.name}</span>
                                  <span className="block text-xs text-muted">{p.address}</span>
                                </span>
                              </a>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </Panel>
        </div>

        <Panel title="Today’s training">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <p className="eyebrow mb-2 flex items-center gap-1.5"><Dumbbell size={14} strokeWidth={1.5} aria-hidden /> Workout</p>
              {todaysWorkout ? (
                <Link href="/ai-coach/workouts" className="block rounded-xl bg-surface p-4 hover:ring-1 hover:ring-primary">
                  <p className="font-medium">Day {todaysWorkout.day}: {todaysWorkout.title}</p>
                  <p className="text-sm text-muted">{todaysWorkout.exercises.length} exercises</p>
                </Link>
              ) : (
                <Empty>No workout today. <Link href="/ai-coach/workouts" className="font-medium text-primary">Make a plan</Link></Empty>
              )}
            </div>
            <div>
              <p className="eyebrow mb-2 flex items-center gap-1.5"><Target size={14} strokeWidth={1.5} aria-hidden /> Drills</p>
              {openDrills.length === 0 ? (
                <Empty>No drills assigned. <Link href="/ai-coach/drills" className="font-medium text-primary">Generate one</Link></Empty>
              ) : (
                <ul className="flex flex-col gap-2">
                  {openDrills.map((d) => (
                    <li key={d.id}>
                      <Link href={`/ai-coach/drills?drill=${d.id}`} className="block rounded-xl bg-surface p-4 hover:ring-1 hover:ring-primary">
                        <p className="font-medium">{d.title}</p>
                        <p className="text-sm text-muted">{d.content.durationMinutes} min · {d.focus}</p>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </Panel>
      </div>
    </>
  );
}
