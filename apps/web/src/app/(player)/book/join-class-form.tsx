"use client";

import { useForm } from "@/lib/use-form";
import { Errors } from "@/components/form";
import { joinClassByCode } from "../actions";

export function JoinClassForm() {
  const { state, onSubmit, pending } = useForm(joinClassByCode);
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2">
      <label htmlFor="code" className="sr-only">Class code</label>
      <div className="flex gap-2">
        <input id="code" name="code" required maxLength={6} placeholder="ABC234" autoComplete="off" className="input font-mono uppercase tracking-widest" />
        <button type="submit" disabled={pending} className="btn">Find</button>
      </div>
      <Errors state={state} name="code" />
    </form>
  );
}
