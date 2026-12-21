import { PLAYER_TIERS } from "@courtside/shared";
import type { playerProfiles } from "@/db/schema";

/** "2 of 3 AI analyses left this month" meter. */
export function UsageMeter({ profile, used }: { profile: typeof playerProfiles.$inferSelect; used: number }) {
  const cap = PLAYER_TIERS[profile.tier].aiAnalysesPerMonth;
  if (cap === null) return <p className="text-sm text-muted">Unlimited AI analyses on {PLAYER_TIERS[profile.tier].name}.</p>;
  const left = Math.max(0, cap - used);
  return (
    <div>
      <div className="flex justify-between text-sm">
        <span className="text-muted">AI analyses this month</span>
        <span className="font-mono">{left} of {cap} left</span>
      </div>
      <div className="mt-2 h-1.5 rounded-full bg-surface">
        <div className="h-1.5 rounded-full bg-primary" style={{ width: `${(left / cap) * 100}%` }} />
      </div>
    </div>
  );
}
