import { Smartphone, Watch } from "lucide-react";
import { requirePlayer } from "@/lib/dal";
import { formatDate } from "@/lib/format";
import { getLineCallingSessions } from "@/lib/sample/analytics";
import { Empty, Locked, PageHeader, Panel, SubNav } from "@/components/ui";
import { ANALYTICS_SECTIONS } from "../nav";

const SETUP = [
  "Mount your phone on the fence behind the baseline, about 6–8 ft high, angled slightly down.",
  "Make sure the camera sees all four court lines with nothing in the way.",
  "Tap Calibrate. The camera finds the white lines; hold still for a few seconds.",
  "Start the match on your Apple Watch. Calls show on your wrist in about half a second; tap Challenge on close ones.",
];

export default async function LineCallingPage() {
  const { profile } = await requirePlayer();
  const header = (
    <>
      <PageHeader eyebrow="Analytics" title="Live line calling" />
      <SubNav items={ANALYTICS_SECTIONS} current="/analytics/line-calling" />
    </>
  );
  if (profile.tier !== "grandSlam") {
    return (
      <>
        {header}
        <Panel className="max-w-xl"><Locked>Live line calling with your phone and Apple Watch comes with Grand Slam.</Locked></Panel>
      </>
    );
  }
  const sessions = await getLineCallingSessions(profile.userId);

  return (
    <>
      {header}
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Set up on court">
          <ol className="flex flex-col gap-3 text-sm">
            {SETUP.map((s, i) => (
              <li key={i} className="flex gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-surface font-mono text-xs">{i + 1}</span>
                {s}
              </li>
            ))}
          </ol>
          <p className="mt-4 flex items-center gap-2 text-xs text-muted">
            <Smartphone size={14} strokeWidth={1.5} aria-hidden /> Runs in the Courtside phone app
            <Watch size={14} strokeWidth={1.5} className="ml-2" aria-hidden /> Apple Watch required
          </p>
        </Panel>

        <div className="flex flex-col gap-4 lg:col-span-2">
          {sessions.length === 0 && <Panel><Empty>No matches tracked yet.</Empty></Panel>}
          {sessions.map((s) => {
            const challenged = s.calls.filter((c) => c.challenged).length;
            return (
              <Panel key={s.id} title={`vs ${s.opponent}`} sample action={<span className="font-mono text-sm">{s.score}</span>}>
                <p className="mb-3 text-xs text-muted">{formatDate(s.date)} · {s.court} · {s.calls.length} close calls · {challenged} challenged</p>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-muted">
                      <th className="pb-2 font-medium">Time</th>
                      <th className="pb-2 font-medium">Call</th>
                      <th className="pb-2 text-right font-medium">Margin</th>
                      <th className="pb-2 text-right font-medium">Challenge</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.calls.map((c) => (
                      <tr key={c.id} className="border-t border-ink/10">
                        <td className="py-2 font-mono text-muted">{c.time}</td>
                        <td><span className={`badge ${c.call === "OUT" ? "bg-primary" : "bg-accent"}`}>{c.call}</span></td>
                        <td className="text-right font-mono">{c.marginCm > 0 ? "+" : ""}{c.marginCm} cm</td>
                        <td className="text-right text-muted">{c.challenged ? (c.overturned ? "Overturned" : "Upheld") : "–"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Panel>
            );
          })}
        </div>
      </div>
    </>
  );
}
