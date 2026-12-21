import { requirePlayer } from "@/lib/dal";
import { formatDate } from "@/lib/format";
import { getBiometrics } from "@/lib/sample/analytics";
import { Locked, PageHeader, Panel, SubNav } from "@/components/ui";
import { ANALYTICS_SECTIONS } from "./nav";
import { Bars } from "./bars";

export default async function AnalyticsPage() {
  const { profile } = await requirePlayer();
  const header = (
    <>
      <PageHeader eyebrow="Analytics" title="Your game, measured" />
      <SubNav items={ANALYTICS_SECTIONS} current="/analytics" />
    </>
  );
  // Spec: wearable syncing is Masters (heart rate + Strava) and Grand Slam (adds sleep and line calling).
  if (profile.tier === "qualis") {
    return (
      <>
        {header}
        <Panel title="Wearables & biometrics" className="max-w-xl">
          <Locked>Sync heart rate and Strava with Masters. Grand Slam adds sleep changes and live line calling on your Apple Watch.</Locked>
        </Panel>
      </>
    );
  }
  const b = await getBiometrics(profile.userId);
  const full = profile.tier === "grandSlam";
  const totalZone = b.zones.reduce((s, z) => s + z.minutes, 0);

  return (
    <>
      {header}
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Heart rate" sample className="lg:col-span-2">
          <p className="mb-4 text-xs text-muted">{b.source} · synced {b.lastSync}</p>
          <dl className="mb-5 grid grid-cols-3 gap-3">
            {[["Resting", b.restingHr], ["Match avg", b.avgMatchHr], ["Max", b.maxHr]].map(([k, v]) => (
              <div key={k}>
                <dt className="text-sm text-muted">{k}</dt>
                <dd className="metric">{v}<span className="text-sm font-normal text-muted"> bpm</span></dd>
              </div>
            ))}
          </dl>
          <h3 className="mb-2 text-sm font-medium">Time in zones, last 7 days</h3>
          <ul className="flex flex-col gap-2">
            {b.zones.map((z) => (
              <li key={z.zone} className="grid grid-cols-[6.5rem_1fr_4rem] items-center gap-3 text-sm" title={`Zone ${z.zone} ${z.label}: ${z.minutes} min`}>
                <span className="text-muted">Z{z.zone} {z.label}</span>
                <span className="h-2 rounded-full bg-surface">
                  <span className="block h-2 rounded-full bg-primary" style={{ width: `${(z.minutes / totalZone) * 100}%` }} />
                </span>
                <span className="text-right font-mono">{z.minutes} min</span>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="Strava" sample>
          <dl className="flex flex-col gap-3">
            {b.strava.map((s) => (
              <div key={s.label}>
                <dt className="text-sm text-muted">{s.label}</dt>
                <dd className="metric">{s.value}</dd>
              </div>
            ))}
          </dl>
        </Panel>

        <Panel title="Recovery, last 14 days" sample className="lg:col-span-3 xl:col-span-1">
          <p className="metric mb-2">{b.recovery.at(-1)!.score}<span className="text-sm font-normal text-muted"> today</span></p>
          <Bars label="Daily recovery score, last 14 days" unit="/ 100" max={100} data={b.recovery.map((r) => ({ key: r.date, label: formatDate(r.date), value: r.score }))} />
        </Panel>

        <Panel title="Sleep, last 14 days" sample={full} className="lg:col-span-3 xl:col-span-2">
          {full ? (
            <>
              <p className="metric mb-2">{b.sleep.at(-1)!.hours}<span className="text-sm font-normal text-muted"> h last night</span></p>
              <Bars label="Hours of sleep, last 14 days" unit="h" max={10} data={b.sleep.map((s) => ({ key: s.date, label: formatDate(s.date), value: s.hours }))} />
            </>
          ) : (
            <Locked>Sleep changes come with Grand Slam.</Locked>
          )}
        </Panel>
      </div>
    </>
  );
}
