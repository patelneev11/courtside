"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { backhandStyles, dominantHands, surfaces, type PlayerProfileInput } from "@courtside/shared";
import { useForm } from "@/lib/use-form";
import { Errors, FormMessage } from "@/components/form";
import { savePlayerProfile } from "./actions";

const noopSubscribe = () => () => {};
const label = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function ChipGroup({ name, options, value }: { name: string; options: readonly string[]; value?: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <label key={o} className="chip cursor-pointer">
          <input type="radio" name={name} value={o} defaultChecked={value === o} required className="sr-only" />
          {label(o)}
        </label>
      ))}
    </div>
  );
}

const STEPS = ["About you", "Your game", "Where you play"] as const;

/**
 * The Player Card. `stepped` shows one section at a time (onboarding); otherwise all at once (Profile).
 * All fields stay in the DOM so one submit sends everything.
 */
export function PlayerCardForm({ profile, stepped = false }: { profile: PlayerProfileInput | null; stepped?: boolean }) {
  const { state, onSubmit, pending } = useForm(savePlayerProfile);
  const [step, setStep] = useState(0);
  const sections = useRef<(HTMLFieldSetElement | null)[]>([]);
  const browserTz = useSyncExternalStore(noopSubscribe, () => Intl.DateTimeFormat().resolvedOptions().timeZone, () => "");
  const tz = profile?.timezone ?? browserTz;
  const shown = (i: number) => !stepped || i === step;

  const next = () => {
    const inputs = sections.current[step]?.querySelectorAll("input") ?? [];
    for (const input of inputs) if (!input.reportValidity()) return;
    setStep((s) => s + 1);
  };

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-6">
      {stepped && (
        <ol className="flex gap-2" aria-label="Steps">
          {STEPS.map((s, i) => (
            <li key={s} className="flex-1">
              <div className={`h-1 rounded-full ${i <= step ? "bg-primary" : "bg-surface"}`} />
              <p className={`mt-2 text-xs font-medium ${i === step ? "text-ink" : "text-muted"}`}>{s}</p>
            </li>
          ))}
        </ol>
      )}

      <fieldset ref={(el) => { sections.current[0] = el; }} hidden={!shown(0)} className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="displayName" className="label">Name</label>
          <input id="displayName" name="displayName" required defaultValue={profile?.displayName} autoComplete="name" className="input" />
          <Errors state={state} name="displayName" />
        </div>
        <div>
          <label htmlFor="utr" className="label">UTR rating <span className="font-normal text-muted">(optional)</span></label>
          <input id="utr" name="utr" type="number" step="0.01" min="1" max="16.5" defaultValue={profile?.utr ?? ""} placeholder="e.g. 6.25" className="input font-mono" />
          <Errors state={state} name="utr" />
        </div>
      </fieldset>

      <fieldset ref={(el) => { sections.current[1] = el; }} hidden={!shown(1)} className="flex flex-col gap-4">
        <div>
          <p className="label">Dominant hand</p>
          <ChipGroup name="dominantHand" options={dominantHands} value={profile?.dominantHand} />
          <Errors state={state} name="dominantHand" />
        </div>
        <div>
          <p className="label">Backhand</p>
          <ChipGroup name="backhand" options={backhandStyles} value={profile?.backhand} />
          <Errors state={state} name="backhand" />
        </div>
        <div>
          <p className="label">Preferred surface</p>
          <ChipGroup name="preferredSurface" options={surfaces} value={profile?.preferredSurface} />
          <Errors state={state} name="preferredSurface" />
        </div>
      </fieldset>

      <fieldset ref={(el) => { sections.current[2] = el; }} hidden={!shown(2)} className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="homeLocation" className="label">Home location</label>
          <input id="homeLocation" name="homeLocation" required defaultValue={profile?.homeLocation} placeholder="e.g. Arlington Heights, IL" className="input" />
          <Errors state={state} name="homeLocation" />
        </div>
        <div>
          <label htmlFor="radiusMiles" className="label">Search radius (miles)</label>
          <input id="radiusMiles" name="radiusMiles" type="number" min="1" max="100" required defaultValue={profile?.radiusMiles ?? 15} className="input font-mono" />
          <Errors state={state} name="radiusMiles" />
        </div>
        <div>
          <label htmlFor="timezone" className="label">Timezone</label>
          <input key={tz} id="timezone" name="timezone" required defaultValue={tz} className="input" />
          <Errors state={state} name="timezone" />
        </div>
      </fieldset>

      <FormMessage state={state} />
      <div className="flex gap-3">
        {stepped && step > 0 && (
          <button type="button" onClick={() => setStep((s) => s - 1)} className="btn-quiet gap-2">
            <ArrowLeft size={16} strokeWidth={1.5} aria-hidden /> Back
          </button>
        )}
        {stepped && step < STEPS.length - 1 ? (
          <button type="button" onClick={next} className="btn gap-2">
            Next <ArrowRight size={16} strokeWidth={1.5} aria-hidden />
          </button>
        ) : (
          <button type="submit" disabled={pending} className="btn">
            {pending ? "Saving…" : stepped ? "Create my Player Card" : "Save Player Card"}
          </button>
        )}
      </div>
    </form>
  );
}
