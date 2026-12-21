import { requirePlayer } from "@/lib/dal";
import { getPlaystyleReport, PLAYSTYLES } from "@/lib/sample/analytics";
import { PlayerSilhouette } from "@/components/silhouette";
import { Locked, PageHeader, Panel, SubNav } from "@/components/ui";
import { ANALYTICS_SECTIONS } from "../nav";

export default async function PlaystylePage() {
  const { profile } = await requirePlayer();
  const header = (
    <>
      <PageHeader eyebrow="Analytics" title="Playstyle analysis" />
      <SubNav items={ANALYTICS_SECTIONS} current="/analytics/playstyle" />
    </>
  );
  if (profile.tier === "qualis") {
    return (
      <>
        {header}
        <Panel className="max-w-xl"><Locked>Playstyle analysis comes with Masters. Grand Slam adds deep, unlimited analysis.</Locked></Panel>
      </>
    );
  }
  const r = await getPlaystyleReport(profile.userId);

  return (
    <>
      {header}
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel sample className="flex flex-col items-center text-center">
          <div className="flex size-40 items-center justify-center rounded-full bg-surface">
            <PlayerSilhouette label={`${r.playstyle} badge`} className="h-28 fill-current text-primary" />
          </div>
          <p className="eyebrow mt-4">Your playstyle</p>
          <h2 className="text-xl font-semibold">{r.playstyle}</h2>
          <p className="text-sm text-muted">From {r.matchesAnalyzed} matches</p>
          <ul className="mt-3 flex flex-wrap justify-center gap-2">
            {r.traits.map((t) => <li key={t} className="chip">{t}</li>)}
          </ul>
          <p className="mt-4 text-xs text-muted">Types: {PLAYSTYLES.join(" · ")}</p>
        </Panel>

        <div className="grid gap-4 lg:col-span-2 md:grid-cols-2">
          <Panel title="Strengths" sample>
            <ul className="flex flex-col gap-2 text-sm">{r.strengths.map((s) => <li key={s}>{s}</li>)}</ul>
          </Panel>
          <Panel title="Weaknesses" sample>
            <ul className="flex flex-col gap-2 text-sm">{r.weaknesses.map((s) => <li key={s}>{s}</li>)}</ul>
          </Panel>
          <Panel title="Shot mix" sample>
            <ul className="flex flex-col gap-2">
              {r.shotMix.map((s) => (
                <li key={s.shot} className="grid grid-cols-[5rem_1fr_3rem] items-center gap-3 text-sm" title={`${s.shot}: ${s.percent}%`}>
                  <span className="text-muted">{s.shot}</span>
                  <span className="h-2 rounded-full bg-surface"><span className="block h-2 rounded-full bg-primary" style={{ width: `${s.percent}%` }} /></span>
                  <span className="text-right font-mono">{s.percent}%</span>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title="Serve & rallies" sample>
            <dl className="grid grid-cols-2 gap-3">
              {[
                ["1st serve in", `${r.serve.firstInPercent}%`],
                ["1st serve won", `${r.serve.firstWonPercent}%`],
                ["2nd serve won", `${r.serve.secondWonPercent}%`],
                ["Double faults / set", r.serve.doubleFaultsPerSet.toFixed(1)],
              ].map(([k, v]) => (
                <div key={k}><dt className="text-xs text-muted">{k}</dt><dd className="font-mono text-lg font-semibold">{v}</dd></div>
              ))}
            </dl>
            <h3 className="mb-2 mt-4 text-sm font-medium">Rally length</h3>
            <ul className="flex flex-col gap-1 text-sm">
              {r.rallyLengths.map((b) => (
                <li key={b.bucket} className="flex justify-between"><span className="text-muted">{b.bucket}</span><span className="font-mono">{b.percent}%</span></li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </>
  );
}
