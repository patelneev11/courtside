import Link from "next/link";
import { Activity, CalendarDays, HeartPulse, Moon, Route, Watch } from "lucide-react";
import { PLAYER_TIERS } from "@courtside/shared";
import { requirePlayer } from "@/lib/dal";
import { getConnections, type Connection } from "@/lib/sample/people";
import { PageHeader, Panel } from "@/components/ui";
import { StubForm } from "@/components/stub-form";
import { saveNotifications, toggleConnection } from "../../todo-actions";

const ICONS: Record<Connection["id"], typeof Route> = {
  strava: Route,
  "apple-watch": Watch,
  whoop: HeartPulse,
  oura: Moon,
  "apple-calendar": CalendarDays,
  "google-calendar": CalendarDays,
};

export default async function ConnectionsPage() {
  const { profile } = await requirePlayer();
  const tier = PLAYER_TIERS[profile.tier];
  const { apps, notifications, phone } = await getConnections(profile.userId);

  // Spec: wearables are Masters (basic: heart rate + Strava) and Grand Slam (full); calendar sync is Grand Slam.
  function lockedReason(id: Connection["id"]): string | null {
    if (id === "strava") return null;
    if (id.endsWith("calendar")) return tier.calendarSync ? null : "Grand Slam";
    if (profile.tier === "qualis") return "Masters";
    if (id === "oura" && profile.tier !== "grandSlam") return "Grand Slam";
    return null;
  }

  return (
    <>
      <Link href="/profile" className="text-sm text-muted hover:text-ink">← Profile</Link>
      <PageHeader eyebrow="Profile" title="Connected apps & hardware" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Apps & devices" sample>
          <ul className="flex flex-col divide-y divide-ink/10">
            {apps.map((a) => {
              const Icon = ICONS[a.id];
              const locked = lockedReason(a.id);
              return (
                <li key={a.id} className="flex items-center gap-3 py-3">
                  <Icon size={20} strokeWidth={1.5} className="shrink-0 text-primary" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{a.name}</span>
                    <span className="block text-xs text-muted">{a.connected ? a.detail : a.description}</span>
                  </span>
                  {locked ? (
                    <Link href="/profile/membership" className="text-xs font-medium text-muted hover:text-ink">{locked}</Link>
                  ) : (
                    <StubForm action={toggleConnection}>
                      <input type="hidden" name="id" value={a.id} />
                      <button type="submit" className={a.connected ? "btn-quiet text-sm" : "btn text-sm"}>{a.connected ? "Disconnect" : "Connect"}</button>
                    </StubForm>
                  )}
                </li>
              );
            })}
          </ul>
          {profile.tier === "masters" && (
            <p className="mt-3 flex items-center gap-2 text-xs text-muted">
              <Activity size={14} strokeWidth={1.5} aria-hidden /> Masters syncs heart rate and Strava. Live line calling and sleep come with Grand Slam.
            </p>
          )}
        </Panel>

        <Panel title="Notifications" sample>
          <StubForm action={saveNotifications}>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted">
                  <th className="pb-2 font-medium">Alert</th>
                  <th className="w-16 pb-2 text-center font-medium">Push</th>
                  <th className="w-16 pb-2 text-center font-medium">Text</th>
                </tr>
              </thead>
              <tbody>
                {notifications.map((n) => {
                  const weatherLocked = n.id === "weather" && !tier.weatherAlerts;
                  return (
                    <tr key={n.id} className="border-t border-ink/10">
                      <td className="py-2.5">
                        {n.label}
                        {weatherLocked && <span className="block text-xs text-muted">Masters and up</span>}
                      </td>
                      <td className="text-center"><input type="checkbox" name={`${n.id}.push`} defaultChecked={n.push && !weatherLocked} disabled={weatherLocked} aria-label={`${n.label} push`} className="size-4 accent-primary" /></td>
                      <td className="text-center"><input type="checkbox" name={`${n.id}.sms`} defaultChecked={n.sms && !weatherLocked} disabled={weatherLocked} aria-label={`${n.label} text`} className="size-4 accent-primary" /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <label htmlFor="phone" className="label mt-4">Mobile number for texts</label>
            <input id="phone" name="phone" type="tel" autoComplete="tel" defaultValue={phone ?? ""} className="input" />
            <button type="submit" className="btn mt-3">Save</button>
          </StubForm>
        </Panel>
      </div>
    </>
  );
}
