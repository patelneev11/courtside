"use client";

import { useForm } from "@/lib/use-form";
import { DAY_NAMES, type CoachClassInput } from "@courtside/shared";
import { saveClass } from "../actions";
import { Errors } from "../profile-form";

export function ClassForm({
  initial,
}: {
  initial: (CoachClassInput & { id: string; pricePerSession: string }) | null;
}) {
  const { state, onSubmit, pending } = useForm(saveClass);
  const days = new Set(initial?.daysOfWeek ?? []);

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="name" className="label">Class name</label>
          <input id="name" name="name" required defaultValue={initial?.name} placeholder="e.g. Tuesday Cardio Clinic" className="input" />
          <Errors state={state} name="name" />
        </div>
        <div>
          <label htmlFor="location" className="label">Location</label>
          <input id="location" name="location" required defaultValue={initial?.location} placeholder="Club and court" className="input" />
          <Errors state={state} name="location" />
        </div>
      </div>

      <fieldset>
        <legend className="label">Repeats every</legend>
        <div className="flex flex-wrap gap-2">
          {DAY_NAMES.map((d, i) => (
            <label key={d} className="flex items-center gap-2 rounded-xl border border-ink/15 px-3 py-2 has-[:checked]:border-primary has-[:checked]:text-primary">
              <input type="checkbox" name="daysOfWeek" value={i} defaultChecked={days.has(i)} className="accent-primary" />
              {d}
            </label>
          ))}
        </div>
        <Errors state={state} name="daysOfWeek" />
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-4">
        <div>
          <label htmlFor="startTime" className="label">Start time</label>
          <input id="startTime" name="startTime" type="time" required defaultValue={initial?.startTime} className="input" />
          <Errors state={state} name="startTime" />
        </div>
        <div>
          <label htmlFor="durationMinutes" className="label">Length (min)</label>
          <input id="durationMinutes" name="durationMinutes" type="number" min={15} max={480} step={5} required defaultValue={initial?.durationMinutes ?? 60} className="input font-mono" />
          <Errors state={state} name="durationMinutes" />
        </div>
        <div>
          <label htmlFor="startsOn" className="label">First session</label>
          <input id="startsOn" name="startsOn" type="date" required defaultValue={initial?.startsOn} className="input" />
          <Errors state={state} name="startsOn" />
        </div>
        <div>
          <label htmlFor="endsOn" className="label">Last session <span className="text-muted">(optional)</span></label>
          <input id="endsOn" name="endsOn" type="date" defaultValue={initial?.endsOn ?? ""} className="input" />
          <Errors state={state} name="endsOn" />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <div>
          <label htmlFor="playerCap" className="label">Player cap</label>
          <input id="playerCap" name="playerCap" type="number" min={1} max={100} required defaultValue={initial?.playerCap ?? 8} className="input font-mono" />
          <Errors state={state} name="playerCap" />
        </div>
        <div>
          <label htmlFor="pricePerSession" className="label">Price per session (USD)</label>
          <input id="pricePerSession" name="pricePerSession" inputMode="decimal" required defaultValue={initial?.pricePerSession} placeholder="35" className="input font-mono" />
          <Errors state={state} name="pricePerSessionCents" />
        </div>
      </div>

      <div>
        <label htmlFor="description" className="label">Description <span className="text-muted">(optional)</span></label>
        <textarea id="description" name="description" rows={3} defaultValue={initial?.description} className="input" />
        <Errors state={state} name="description" />
      </div>

      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className="btn">
          {pending ? "Saving…" : initial ? "Save class" : "Create class"}
        </button>
        {state.message && <p className="field-error" role="alert">{state.message}</p>}
      </div>
    </form>
  );
}
