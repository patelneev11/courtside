"use client";

import { useRef } from "react";
import { useForm } from "@/lib/use-form";
import { Errors, FormMessage } from "@/components/form";
import { generateDrill } from "../../actions";

const ideas = ["Backhand consistency", "First-serve percentage", "Moving to short balls", "Returning big serves"];

export function DrillForm() {
  const { state, onSubmit, pending } = useForm(generateDrill);
  const input = useRef<HTMLTextAreaElement>(null);
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      <label htmlFor="focus" className="label">What do you want to work on?</label>
      <textarea ref={input} id="focus" name="focus" required minLength={3} maxLength={500} rows={3} placeholder="e.g. My backhand floats long when I’m rushed" className="input" />
      <Errors state={state} name="focus" />
      <div className="flex flex-wrap gap-2">
        {ideas.map((i) => (
          <button key={i} type="button" onClick={() => { if (input.current) input.current.value = i; }} className="chip text-xs">{i}</button>
        ))}
      </div>
      <FormMessage state={state} />
      <button type="submit" disabled={pending} className="btn">{pending ? "Designing your drill…" : "Generate drill"}</button>
    </form>
  );
}
