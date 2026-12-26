import Link from "next/link";
import {
  Activity,
  ArrowRight,
  CalendarPlus,
  Check,
  CloudRain,
  House,
  MessageSquare,
  Sparkles,
  Trophy,
  UserRound,
  Video,
  Watch,
} from "lucide-react";
import { COACH_TIERS, PLAYER_TIERS, PLAYER_TIER_ORDER } from "@courtside/shared";
import { getSwingClip } from "@/lib/sample/analytics";
import { BrandLink } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { CourtDiagram } from "@/components/court-diagram";
import { SwingHud } from "@/app/(player)/analytics/swing/hud";
import type { DrillContent } from "@/db/schema";

const HERO_DRILL: DrillContent = {
  summary: "Deep crosscourt forehand pattern into open deuce-side corner.",
  durationMinutes: 15,
  steps: [],
  coachingCues: [],
  players: [
    { label: "YOU", x: 0.32, y: 0.88 },
    { label: "TARGET", x: 0.72, y: 0.16 },
  ],
  ballPath: [
    { x: 0.32, y: 0.88 },
    { x: 0.74, y: 0.18 },
    { x: 0.68, y: 0.85 },
    { x: 0.24, y: 0.2 },
  ],
};

const PLAYER_PILLARS = [
  {
    tab: "01 · Home",
    title: "Daily Court Dashboard",
    description:
      "Upcoming court bookings, lessons, and classes with one-tap Book Again, proactive rain and wind alerts with nearby indoor courts, and your daily training snapshot.",
    icon: House,
  },
  {
    tab: "02 · Book",
    title: "Courts, Coaches & Gear",
    description:
      "Live partner-club court availability with split payments, local coaches by radius, USTA and club tournaments, 6-character class codes, and AI racket matching.",
    icon: CalendarPlus,
  },
  {
    tab: "03 · Challenge",
    title: "Strava, Matchmaking & Ladders",
    description:
      "Sync court time, distance, and calories from Strava, pair with local players of similar UTR around open courts, and climb verified city and club ladders.",
    icon: Trophy,
  },
  {
    tab: "04 · AI Coach",
    title: "Chat, SMS & Dynamic Plans",
    description:
      "Ask the AI Coach in-app or text MMS clips directly from Messages. Generate animated court drills and 3-, 5-, or 7-day workout logs from your gym or equipment.",
    icon: Sparkles,
  },
  {
    tab: "05 · Analytics",
    title: "Line Calling & Playstyle",
    description:
      "Fence-mounted phone vision delivers ~0.5 s IN/OUT calls to your Apple Watch alongside heart rate zones, sleep recovery, and 6-archetype Deep Playstyle Analysis.",
    icon: Activity,
  },
  {
    tab: "06 · Profile",
    title: "Player Card & Tennis Bag",
    description:
      "Keep your UTR, dominant hand, backhand, and preferred surface alongside your Virtual Tennis Bag for stringing reminders and connected wearables.",
    icon: UserRound,
  },
];

const PLAYER_TIER_BULLETS: Record<keyof typeof PLAYER_TIERS, string[]> = {
  qualis: [
    "8% platform fee per booking + Stripe fees",
    "Courts, lessons, classes & gear search",
    "In-app chat with booked coaches",
    "Basic Strava logging",
    "3 AI analyses per month",
  ],
  masters: [
    "1.5% platform fee per booking + Stripe fees",
    "Expanded AI drills, workouts, playstyle & gear recs",
    "25 text-only AI Coach SMS per month",
    "Live weather & court-surface alerts",
    "Heart rate & Strava wearable syncing",
  ],
  grandSlam: [
    "0% platform booking fees (Stripe fees only)",
    "1-month free trial included",
    "Unlimited AI & MMS video clip coaching",
    "Apple Watch live line calling + sleep recovery",
    "Calendar sync & priority peak-hour court access",
  ],
};

function formatPrice(cents: number) {
  if (cents === 0) return "$0";
  const dollars = cents / 100;
  return Number.isInteger(dollars) ? `$${dollars}` : `$${dollars.toFixed(2)}`;
}

export default async function MarketingPage() {
  const sampleClip = await getSwingClip("marketing-preview");

  return (
    <div className="flex min-h-full flex-1 flex-col bg-bg text-ink">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-ink/8 bg-bg/85 backdrop-blur-md dark:border-accent/30">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
          <BrandLink href="/" />
          <nav className="hidden items-center gap-7 text-sm font-medium text-muted md:flex" aria-label="Primary">
            <a href="#players" className="transition-colors hover:text-ink">Players</a>
            <a href="#biomechanics" className="transition-colors hover:text-ink">Biomechanics</a>
            <a href="#coaches" className="transition-colors hover:text-ink">Coaches</a>
            <a href="#pricing" className="transition-colors hover:text-ink">Pricing</a>
          </nav>
          <div className="flex items-center gap-2.5">
            <ThemeToggle compact />
            <Link href="/login" className="hidden text-sm font-medium text-muted transition-colors hover:text-ink sm:inline-flex sm:px-2">
              Sign in
            </Link>
            <Link href="/home" className="btn px-3.5 py-2 text-xs sm:text-sm">
              Open App
              <ArrowRight size={15} strokeWidth={1.5} aria-hidden />
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="court-grid relative overflow-hidden border-b border-ink/8 dark:border-accent/30">
          <div className="mx-auto grid w-full max-w-6xl items-center gap-12 px-5 py-16 sm:px-8 sm:py-24 lg:grid-cols-12">
            <div className="flex flex-col items-start gap-6 lg:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-accent/20 bg-surface/90 px-3 py-1 text-xs font-medium text-accent dark:border-accent/50 dark:text-ink">
                <span className="size-1.5 rounded-full bg-primary" aria-hidden />
                Roland-Garros Edition · Players &amp; Coaches
              </div>

              <h1 className="text-4xl font-semibold leading-[1.06] tracking-[-0.035em] text-accent sm:text-5xl lg:text-[54px] dark:text-ink">
                Every court, coach, and stroke.{" "}
                <span className="text-primary">In one hub.</span>
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-muted sm:text-lg">
                Courtside brings live court booking, vetted local coaches, biomechanical swing telemetry, and Apple Watch line calling into one clean workspace for players and coaches.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link href="/home" className="btn px-5 py-3 text-sm">
                  I’m a player
                  <ArrowRight size={16} strokeWidth={1.5} aria-hidden />
                </Link>
                <Link href="/coach" className="btn-accent px-5 py-3 text-sm">
                  Coach Portal
                </Link>
                <ThemeToggle />
              </div>

              <dl className="mt-4 grid w-full max-w-md grid-cols-3 gap-4 border-t border-ink/10 pt-5 dark:border-accent/35">
                <div>
                  <dt className="eyebrow">Line Call</dt>
                  <dd className="mt-1 font-mono text-lg font-semibold text-ink">~0.5 s</dd>
                </div>
                <div>
                  <dt className="eyebrow">Platform Fee</dt>
                  <dd className="mt-1 font-mono text-lg font-semibold text-ink">0%</dd>
                  <dd className="text-[11px] text-muted">Grand Slam &amp; Tour Pro</dd>
                </div>
                <div>
                  <dt className="eyebrow">Workouts</dt>
                  <dd className="mt-1 font-mono text-lg font-semibold text-ink">3 · 5 · 7 d</dd>
                </div>
              </dl>
            </div>

            {/* Right: Live Roland-Garros Court Diagram + Telemetry Card */}
            <div className="lg:col-span-6">
              <div className="rounded-3xl border border-ink/10 bg-surface/85 p-5 shadow-sm backdrop-blur-xs sm:p-6 dark:border-accent/40 dark:bg-surface/75">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="eyebrow">AI Drill Generator · Live Pattern</p>
                    <p className="mt-0.5 text-sm font-semibold text-accent dark:text-ink">
                      Crosscourt Forehand Depth &amp; Recovery
                    </p>
                  </div>
                  <span className="badge font-mono">15 MIN</span>
                </div>

                <div className="grid items-center gap-5 sm:grid-cols-12">
                  <div className="flex justify-center sm:col-span-5">
                    <CourtDiagram drill={HERO_DRILL} title="Crosscourt Forehand Depth" />
                  </div>
                  <div className="flex flex-col gap-3 sm:col-span-7">
                    <div className="rounded-2xl border border-ink/8 bg-bg p-4 dark:border-accent/35">
                      <div className="flex items-center justify-between">
                        <span className="eyebrow">Weather &amp; Surface</span>
                        <CloudRain size={15} strokeWidth={1.5} className="text-primary" aria-hidden />
                      </div>
                      <div className="mt-2 flex items-baseline gap-3">
                        <span className="font-mono text-2xl font-semibold tabular-nums">68°F</span>
                        <span className="text-xs text-muted">
                          <span className="font-mono">10%</span> rain · <span className="font-mono">6</span> mph wind
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs font-medium text-accent dark:text-ink">
                        Ideal clay &amp; hard-court conditions today.
                      </p>
                    </div>

                    <div className="rounded-2xl border border-ink/8 bg-bg p-4 dark:border-accent/35">
                      <div className="flex items-center justify-between">
                        <span className="eyebrow">Apple Watch · Live Line Call</span>
                        <Watch size={15} strokeWidth={1.5} className="text-primary" aria-hidden />
                      </div>
                      <div className="mt-2 flex items-center justify-between">
                        <span className="font-mono text-sm font-semibold text-accent dark:text-ink">
                          BASELINE · IN
                        </span>
                        <span className="badge-clay font-mono">+2.4 cm</span>
                      </div>
                      <p className="mt-1.5 text-xs text-muted">
                        Fence-mounted camera calibrated to all four white lines.
                      </p>
                    </div>

                    <div className="rounded-2xl border border-ink/8 bg-bg p-4 dark:border-accent/35">
                      <div className="flex items-center justify-between">
                        <span className="eyebrow">SMS / MMS AI Coach</span>
                        <MessageSquare size={15} strokeWidth={1.5} className="text-primary" aria-hidden />
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-muted">
                        Text a 10-second serve clip from Messages — auto-saved to Analytics with contact-point feedback.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Courtside for Players — 6-Tab Architecture */}
        <section id="players" className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8 sm:py-24">
          <div className="mb-12 max-w-2xl">
            <p className="eyebrow mb-2 flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-primary" aria-hidden />
              Courtside for Players
            </p>
            <h2 className="text-3xl font-semibold tracking-[-0.03em] text-accent sm:text-4xl dark:text-ink">
              Six focused tabs. Zero clutter.
            </h2>
            <p className="mt-3 text-base leading-relaxed text-muted">
              Every part of a player’s week—booking courts, training with a coach, texting clips to AI, and reviewing match telemetry—lives in one modular layout.
            </p>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {PLAYER_PILLARS.map(({ tab, title, description, icon: Icon }) => (
              <article
                key={tab}
                className="group flex flex-col justify-between rounded-2xl border border-ink/10 bg-surface/55 p-6 transition-all hover:border-primary/45 hover:bg-surface dark:border-accent/35 dark:bg-surface/60"
              >
                <div>
                  <div className="mb-4 flex items-center justify-between">
                    <span className="eyebrow font-mono">{tab}</span>
                    <span className="inline-flex size-9 items-center justify-center rounded-xl border border-ink/10 bg-bg text-accent transition-colors group-hover:border-primary/40 group-hover:text-primary dark:border-accent/40 dark:text-ink">
                      <Icon size={18} strokeWidth={1.5} aria-hidden />
                    </span>
                  </div>
                  <h3 className="text-lg font-semibold tracking-[-0.015em] text-accent dark:text-ink">
                    {title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{description}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Jarvis Biomechanical HUD Interactive Showcase */}
        <section id="biomechanics" className="mx-auto w-full max-w-6xl px-5 pb-20 sm:px-8 sm:pb-24">
          <div className="overflow-hidden rounded-3xl border border-accent/25 bg-accent p-6 text-[#F4F4F2] sm:p-10 dark:border-accent/50 dark:bg-surface">
            <div className="grid items-start gap-10 lg:grid-cols-12">
              <div className="flex flex-col gap-5 lg:col-span-5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E06D44]">
                  Jarvis Biomechanical HUD
                </p>
                <h2 className="text-3xl font-semibold leading-tight tracking-[-0.03em] text-[#F4F4F2]">
                  See your swing like a tour analyst.
                </h2>
                <p className="text-sm leading-relaxed text-[#F4F4F2]/75">
                  Upload any rally or serve clip in AI Coach or Analytics. Kinetic clay-orange and emerald tracking lines map shoulder rotation, hip turn, knee bend, and racket path against ideal form.
                </p>
                <ul className="flex flex-col gap-2.5 text-sm text-[#F4F4F2]/90">
                  {[
                    "Auto-snapping scrubber for Unit Turn, Contact, and Follow-Through",
                    "Live monospace callouts for joint angles, contact height, and racket speed",
                    "Side-by-side filled athletic silhouette comparison — zero stick figures",
                    "Shared with your coach inside the 1-1 Video Feedback Studio",
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <Check size={16} strokeWidth={1.75} className="mt-0.5 shrink-0 text-[#E06D44]" aria-hidden />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <div className="pt-2">
                  <Link href="/analytics/swing" className="btn">
                    Try Swing Review in the App
                    <ArrowRight size={15} strokeWidth={1.5} aria-hidden />
                  </Link>
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-bg p-4 text-ink sm:p-5 lg:col-span-7">
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <p className="eyebrow">Interactive Preview</p>
                    <p className="text-sm font-semibold text-accent dark:text-ink">{sampleClip.title}</p>
                  </div>
                  <span className="badge-clay font-mono">Scrub phases</span>
                </div>
                <SwingHud clip={sampleClip} />
              </div>
            </div>
          </div>
        </section>

        {/* Courtside for Coaches */}
        <section id="coaches" className="border-y border-ink/8 bg-surface/55 py-20 sm:py-24 dark:border-accent/30 dark:bg-surface/35">
          <div className="mx-auto grid w-full max-w-6xl items-center gap-12 px-5 sm:px-8 lg:grid-cols-12">
            <div className="flex flex-col items-start gap-5 lg:col-span-6">
              <p className="eyebrow flex items-center gap-2">
                <span className="size-1.5 rounded-full bg-primary" aria-hidden />
                Courtside for Coaches
              </p>
              <h2 className="text-3xl font-semibold tracking-[-0.03em] text-accent sm:text-4xl dark:text-ink">
                Run your roster, clinics, and payouts without the admin drag.
              </h2>
              <p className="text-base leading-relaxed text-muted">
                Start with the live Thin Coach Portal today: publish your USPTA/PTR profile, set weekly 1-on-1 availability, launch recurring group classes with 6-character join codes, and collect automated Stripe Connect payouts.
              </p>
              <div className="flex flex-wrap gap-3 pt-1">
                <Link href="/coach" className="btn-accent px-5 py-3 text-sm">
                  Open Coach Portal
                  <ArrowRight size={16} strokeWidth={1.5} aria-hidden />
                </Link>
                <Link href="/login?next=/coach" className="btn-quiet px-5 py-3 text-sm">
                  Coach Sign In
                </Link>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:col-span-6">
              {[
                {
                  label: "Live now",
                  title: "Bio & USPTA/PTR Profile",
                  body: "Playing background, hourly rates, and local search visibility by player radius.",
                  icon: UserRound,
                },
                {
                  label: "Live now",
                  title: "Schedule & Class Codes",
                  body: "Recurring clinics with player caps, weekly 1-on-1 availability, and instant join codes.",
                  icon: CalendarPlus,
                },
                {
                  label: "Live now",
                  title: "Stripe Connect Payment Hub",
                  body: "Automated lesson payouts, split settlement, and 0% commission on Tour Pro.",
                  icon: Trophy,
                },
                {
                  label: "Next release",
                  title: "1-1 Video Studio & Blasts",
                  body: "Jarvis HUD drawing & voiceover notes, Tutorials Library, and Twilio/OneSignal roster alerts.",
                  icon: Video,
                },
              ].map(({ label, title, body, icon: Icon }) => (
                <div key={title} className="panel flex flex-col gap-2.5">
                  <div className="flex items-center justify-between">
                    <span className={label === "Live now" ? "badge" : "badge-clay"}>{label}</span>
                    <Icon size={16} strokeWidth={1.5} className="text-muted" aria-hidden />
                  </div>
                  <h3 className="text-sm font-semibold text-accent dark:text-ink">{title}</h3>
                  <p className="text-xs leading-relaxed text-muted">{body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8 sm:py-24">
          <div className="mb-12 max-w-2xl">
            <p className="eyebrow mb-2 flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-primary" aria-hidden />
              Membership Tiers
            </p>
            <h2 className="text-3xl font-semibold tracking-[-0.03em] text-accent sm:text-4xl dark:text-ink">
              Simple tiers from Qualis to Grand Slam.
            </h2>
            <p className="mt-3 text-base text-muted">
              Start free, lower your booking fees as you play more, and unlock unlimited AI coaching and live line calling when you’re ready.
            </p>
          </div>

          {/* Player Pricing */}
          <div className="grid gap-5 lg:grid-cols-3">
            {PLAYER_TIER_ORDER.map((id) => {
              const tier = PLAYER_TIERS[id];
              const featured = id === "grandSlam";
              return (
                <div
                  key={id}
                  className={`flex flex-col justify-between rounded-2xl border p-6 ${
                    featured
                      ? "border-primary bg-surface shadow-sm ring-1 ring-primary/25 dark:bg-surface"
                      : "border-ink/10 bg-bg dark:border-accent/35 dark:bg-surface/45"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-lg font-semibold text-accent dark:text-ink">{tier.name}</h3>
                      {featured && <span className="badge-clay">1-month free trial</span>}
                    </div>
                    <div className="mt-4 flex items-baseline gap-1.5">
                      <span className="font-mono text-3xl font-semibold tabular-nums text-ink">
                        {formatPrice(tier.monthlyPriceCents)}
                      </span>
                      <span className="text-sm text-muted">/mo</span>
                    </div>
                    <p className="mt-1 font-mono text-xs text-muted">
                      {tier.annualPriceCents !== null
                        ? `or ${formatPrice(tier.annualPriceCents)}/yr`
                        : "Free forever"}
                    </p>

                    <ul className="mt-6 flex flex-col gap-2.5 border-t border-ink/8 pt-5 text-sm dark:border-accent/30">
                      {PLAYER_TIER_BULLETS[id].map((b) => (
                        <li key={b} className="flex items-start gap-2.5 text-ink/90">
                          <Check size={15} strokeWidth={1.75} className="mt-0.5 shrink-0 text-primary" aria-hidden />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Link
                    href={id === "qualis" ? "/home" : "/profile/membership"}
                    className={`mt-7 w-full ${featured ? "btn" : "btn-quiet"}`}
                  >
                    {id === "qualis" ? "Start free" : `Choose ${tier.name}`}
                  </Link>
                </div>
              );
            })}
          </div>

          {/* Coach Pricing Strip */}
          <div className="mt-10 grid gap-5 md:grid-cols-2">
            {(["starter", "tourPro"] as const).map((id) => {
              const tier = COACH_TIERS[id];
              const isPro = id === "tourPro";
              return (
                <div
                  key={id}
                  className={`flex flex-col justify-between gap-4 rounded-2xl border p-6 sm:flex-row sm:items-center ${
                    isPro
                      ? "border-accent/40 bg-accent text-[#F4F4F2] dark:border-accent/60 dark:bg-surface"
                      : "border-ink/10 bg-surface/65 dark:border-accent/35"
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className={`eyebrow ${isPro ? "!text-[#E06D44]" : ""}`}>For Coaches</span>
                      {isPro && <span className="rounded-full bg-[#E06D44]/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#E06D44]">0% Commission</span>}
                    </div>
                    <h3 className={`mt-1 text-lg font-semibold ${isPro ? "text-[#F4F4F2]" : "text-accent dark:text-ink"}`}>
                      {tier.name}
                    </h3>
                    <p className={`mt-1 text-xs leading-relaxed ${isPro ? "text-[#F4F4F2]/75" : "text-muted"}`}>
                      {isPro
                        ? "Keep 100% of lesson & class revenue (minus Stripe fees), unlimited Jarvis video reviews, tutorials & automated blasts."
                        : "10% commission per booking, full Bio, Class Create/Manage, Chat, Payment Hub & up to 5 video reviews/mo."}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-start gap-2 sm:items-end">
                    <div className="flex items-baseline gap-1">
                      <span className={`font-mono text-2xl font-semibold tabular-nums ${isPro ? "text-[#F4F4F2]" : "text-ink"}`}>
                        {formatPrice(tier.monthlyPriceCents)}
                      </span>
                      <span className={`text-xs ${isPro ? "text-[#F4F4F2]/70" : "text-muted"}`}>/mo</span>
                    </div>
                    {tier.annualPriceCents !== null && (
                      <span className={`font-mono text-[11px] ${isPro ? "text-[#F4F4F2]/70" : "text-muted"}`}>
                        or {formatPrice(tier.annualPriceCents)}/yr
                      </span>
                    )}
                    <Link href="/coach" className={isPro ? "btn mt-1 text-xs" : "btn-quiet mt-1 text-xs"}>
                      Start coaching
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-ink/8 bg-surface/50 py-10 dark:border-accent/30 dark:bg-surface/30">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-start justify-between gap-6 px-5 sm:flex-row sm:items-center sm:px-8">
          <div className="flex flex-col gap-1.5">
            <BrandLink href="/" />
            <p className="text-xs text-muted">
              Central hub for tennis players and coaches. Day &amp; Night Session ready.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-sm text-muted">
            <Link href="/home" className="transition-colors hover:text-ink">Player App</Link>
            <Link href="/coach" className="transition-colors hover:text-ink">Coach Portal</Link>
            <Link href="/login" className="transition-colors hover:text-ink">Sign in</Link>
            <ThemeToggle />
          </div>
        </div>
      </footer>
    </div>
  );
}
