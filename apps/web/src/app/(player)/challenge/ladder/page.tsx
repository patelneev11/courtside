import Link from "next/link";
import { requirePlayer } from "@/lib/dal";
import { formatDate } from "@/lib/format";
import { getLadders, getReportedMatches, type ReportedMatch } from "@/lib/sample/challenge";
import { Empty, PageHeader, Panel, SubNav } from "@/components/ui";
import { StubForm } from "@/components/stub-form";
import { reportScore } from "../../todo-actions";
import { Move } from "../move";

const STATUS: Record<ReportedMatch["status"], string> = {
  "awaiting-opponent": "Waiting for opponent to confirm",
  verified: "Verified",
  disputed: "Disputed",
};

export default async function LadderPage({ searchParams }: PageProps<"/challenge/ladder">) {
  const { profile } = await requirePlayer();
  const { id } = await searchParams;
  const [ladders, reported] = await Promise.all([getLadders(profile.userId), getReportedMatches(profile.userId)]);
  const ladder = ladders.find((l) => l.id === id) ?? ladders[0];
  if (!ladder) {
    return (
      <>
        <Link href="/challenge" className="text-sm text-muted hover:text-ink">← Challenge</Link>
        <PageHeader eyebrow="Ladders" title="Ladders" />
        <Empty>No ladders near you yet.</Empty>
      </>
    );
  }

  return (
    <>
      <Link href="/challenge" className="text-sm text-muted hover:text-ink">← Challenge</Link>
      <PageHeader eyebrow="Ladders" title={ladder.name} />
      <SubNav items={ladders.map((l) => ({ href: `/challenge/ladder?id=${l.id}`, label: `${l.name} (${l.scope})` }))} current={`/challenge/ladder?id=${ladder.id}`} />
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Leaderboard" sample className="lg:col-span-2">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted">
                <th className="w-10 pb-2 font-medium">#</th>
                <th className="pb-2 font-medium">Player</th>
                <th className="pb-2 text-right font-medium">UTR</th>
                <th className="pb-2 text-right font-medium">W–L</th>
                <th className="w-12 pb-2 text-right font-medium">Week</th>
              </tr>
            </thead>
            <tbody>
              {ladder.rows.map((r) => (
                <tr key={r.playerId} className={`border-t border-ink/10 ${r.isYou ? "bg-surface font-medium" : ""}`} aria-current={r.isYou ? "true" : undefined}>
                  <td className="py-2.5 pl-1 font-mono text-muted">{r.rank}</td>
                  <td>{r.name}</td>
                  <td className="text-right font-mono">{r.utr.toFixed(2)}</td>
                  <td className="text-right font-mono">{r.wins}–{r.losses}</td>
                  <td><Move move={r.move} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>

        <div className="flex flex-col gap-4">
          <Panel title="Report a score" sample>
            <StubForm action={reportScore} className="flex flex-col gap-3">
              <input type="hidden" name="ladderId" value={ladder.id} />
              <div>
                <label htmlFor="opponent" className="label">Opponent</label>
                <select id="opponent" name="opponent" required className="input">
                  {ladder.rows.filter((r) => !r.isYou).map((r) => <option key={r.playerId} value={r.playerId}>{r.name}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="score" className="label">Score (your games first)</label>
                <input id="score" name="score" required placeholder="6-4, 3-6, 10-7" pattern="^\d{1,2}-\d{1,2}(, ?\d{1,2}-\d{1,2}){0,4}$" className="input font-mono" />
              </div>
              <div>
                <label htmlFor="date" className="label">Date played</label>
                <input id="date" name="date" type="date" required className="input" />
              </div>
              <p className="text-xs text-muted">Your opponent confirms the score before the ladder moves.</p>
              <button type="submit" className="btn self-start">Submit score</button>
            </StubForm>
          </Panel>
          <Panel title="Your reported matches" sample>
            {reported.length === 0 ? (
              <Empty>No reported matches yet.</Empty>
            ) : (
              <ul className="flex flex-col divide-y divide-ink/10 text-sm">
                {reported.map((m) => (
                  <li key={m.id} className="py-2.5">
                    <p className="flex justify-between gap-2">
                      <span>{m.won ? "W" : "L"} vs {m.opponent}</span>
                      <span className="font-mono">{m.score}</span>
                    </p>
                    <p className="text-xs text-muted">{formatDate(m.date)} · {STATUS[m.status]}</p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
