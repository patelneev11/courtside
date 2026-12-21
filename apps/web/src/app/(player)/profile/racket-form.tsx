"use client";

import { useEffect, useRef } from "react";
import { useForm } from "@/lib/use-form";
import { Errors, FormMessage } from "@/components/form";
import { addRacket } from "../actions";

export function RacketForm() {
  const { state, onSubmit, pending } = useForm(addRacket);
  const form = useRef<HTMLFormElement>(null);
  // Clear the fields after a racket is added.
  useEffect(() => {
    if (state.ok) form.current?.reset();
  }, [state]);
  return (
    <form ref={form} onSubmit={onSubmit} className="grid grid-cols-2 gap-3">
      <div className="col-span-2">
        <label htmlFor="racket" className="label">Racket</label>
        <input id="racket" name="racket" required maxLength={120} placeholder="e.g. Babolat Pure Aero 98" className="input" />
        <Errors state={state} name="racket" />
      </div>
      <div className="col-span-2">
        <label htmlFor="strings" className="label">Strings</label>
        <input id="strings" name="strings" maxLength={120} placeholder="e.g. RPM Blast 17" className="input" />
      </div>
      <div>
        <label htmlFor="mainsLbs" className="label">Mains (lbs)</label>
        <input id="mainsLbs" name="mainsLbs" type="number" min="30" max="80" className="input font-mono" />
        <Errors state={state} name="mainsLbs" />
      </div>
      <div>
        <label htmlFor="crossesLbs" className="label">Crosses (lbs)</label>
        <input id="crossesLbs" name="crossesLbs" type="number" min="30" max="80" className="input font-mono" />
        <Errors state={state} name="crossesLbs" />
      </div>
      <div className="col-span-2">
        <label htmlFor="strungOn" className="label">Last strung</label>
        <input id="strungOn" name="strungOn" type="date" className="input" />
      </div>
      <div className="col-span-2 flex flex-col gap-2">
        <FormMessage state={state} />
        <button type="submit" disabled={pending} className="btn-quiet">{pending ? "Adding…" : "Add to bag"}</button>
      </div>
    </form>
  );
}
