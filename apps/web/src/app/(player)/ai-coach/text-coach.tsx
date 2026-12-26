import { MessageSquareText, Video } from "lucide-react";
import { PLAYER_TIERS, type PlayerTierId } from "@courtside/shared";
import { getTextCoach } from "@/lib/sample/people";
import { Empty, Locked, Meter, Panel } from "@/components/ui";

export async function TextCoach({ playerId, tier }: { playerId: string; tier: PlayerTierId }) {
  const limit = PLAYER_TIERS[tier].aiCoachSmsPerMonth;
  if (limit === 0) {
    return (
      <Panel title="Text your AI Coach">
        <Locked>Text your AI Coach from Messages on Masters (25 texts a month) or Grand Slam (unlimited, plus video clip reviews).</Locked>
      </Panel>
    );
  }
  const { number, smsUsed, clips } = await getTextCoach(playerId);
  const mms = limit === null;
  return (
    <Panel title="Text your AI Coach" sample>
      <p className="flex items-center gap-2 text-sm">
        <MessageSquareText size={16} strokeWidth={1.5} className="text-primary" aria-hidden />
        Text <span className="font-medium">{number}</span> from Messages.
      </p>
      {limit !== null && (
        <div className="mt-3">
          <p className="mb-1 flex justify-between text-sm"><span className="text-muted">Texts this month</span><span className="font-mono">{smsUsed}/{limit}</span></p>
          <Meter value={smsUsed} max={limit} label="Texts used this month" />
        </div>
      )}
      {mms ? (
        <>
          <p className="mt-4 text-sm text-muted">Send a video clip and feedback comes back in Messages. Clips save here.</p>
          {clips.length === 0 ? (
            <div className="mt-2"><Empty>No clips yet.</Empty></div>
          ) : (
            <ul className="mt-2 flex flex-col gap-2">
              {clips.map((c) => (
                <li key={c.id} className="rounded-xl bg-surface p-3 text-sm">
                  <p className="flex items-center gap-2 font-medium"><Video size={14} strokeWidth={1.5} aria-hidden />{c.title}<span className="ml-auto text-xs font-normal text-muted">{c.receivedAt}</span></p>
                  <p className="mt-1 text-muted">{c.feedback}</p>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <p className="mt-3 text-sm text-muted">Video clip reviews by text come with Grand Slam.</p>
      )}
    </Panel>
  );
}
