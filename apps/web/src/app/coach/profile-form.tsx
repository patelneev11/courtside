"use client";

import { useSyncExternalStore } from "react";
import { useForm } from "@/lib/use-form";
import { certificationBodies, type CoachProfileInput } from "@courtside/shared";
import type { FormState } from "@/lib/forms";
import { saveProfile } from "./actions";

const noopSubscribe = () => () => {};

export function Errors({ state, name }: { state: FormState; name: string }) {
  const errs = state.errors?.[name];
  return errs ? <p className="field-error">{errs.join(" ")}</p> : null;
}

export function ProfileForm({
  profile,
  submitLabel,
}: {
  profile: (CoachProfileInput & { hourlyRate: string }) | null;
  submitLabel: string;
}) {
  const { state, onSubmit, pending } = useForm(saveProfile);
  const certs = new Map(profile?.certifications.map((c) => [c.body, c.detail]));
  // New coaches default to the browser's timezone. Read on the client only (server renders ""),
  // and the input remounts via `key` once it's known, so server and client HTML match.
  const browserTz = useSyncExternalStore(noopSubscribe, () => Intl.DateTimeFormat().resolvedOptions().timeZone, () => "");
  const tz = profile?.timezone ?? browserTz;

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="displayName" className="label">Name</label>
          <input id="displayName" name="displayName" required defaultValue={profile?.displayName} className="input" />
          <Errors state={state} name="displayName" />
        </div>
        <div>
          <label htmlFor="city" className="label">City</label>
          <input id="city" name="city" required defaultValue={profile?.city} placeholder="e.g. Arlington Heights, IL" className="input" />
          <Errors state={state} name="city" />
        </div>
        <div>
          <label htmlFor="hourlyRate" className="label">Hourly rate (USD)</label>
          <input id="hourlyRate" name="hourlyRate" required inputMode="decimal" defaultValue={profile?.hourlyRate} placeholder="80" className="input font-mono" />
          <Errors state={state} name="hourlyRateCents" />
        </div>
        <div>
          <label htmlFor="timezone" className="label">Timezone</label>
          <input key={tz} id="timezone" name="timezone" required defaultValue={tz} className="input" />
          <Errors state={state} name="timezone" />
        </div>
      </div>

      <fieldset>
        <legend className="label">Certifications</legend>
        <div className="flex flex-col gap-2">
          {certificationBodies.map((body) => (
            <div key={body} className="flex items-center gap-3">
              <label className="flex w-24 items-center gap-2">
                <input type="checkbox" name={`cert_${body}`} defaultChecked={certs.has(body)} className="accent-primary" />
                {body}
              </label>
              <input
                name={`cert_${body}_detail`}
                aria-label={`${body} certification level`}
                defaultValue={certs.get(body)}
                placeholder="Level, e.g. Professional"
                className="input"
              />
            </div>
          ))}
        </div>
        <Errors state={state} name="certifications" />
      </fieldset>

      <div>
        <label htmlFor="bio" className="label">Bio</label>
        <textarea id="bio" name="bio" rows={4} defaultValue={profile?.bio} className="input" />
        <Errors state={state} name="bio" />
      </div>
      <div>
        <label htmlFor="playingBackground" className="label">Playing background</label>
        <textarea id="playingBackground" name="playingBackground" rows={3} defaultValue={profile?.playingBackground} className="input" />
        <Errors state={state} name="playingBackground" />
      </div>

      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className="btn">{pending ? "Saving…" : submitLabel}</button>
        {state.message && <p className="text-sm text-muted" role="status">{state.message}</p>}
      </div>
    </form>
  );
}
