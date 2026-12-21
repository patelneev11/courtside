"use client";

import type { FormState } from "@/lib/forms";

export function Errors({ state, name }: { state: FormState; name: string }) {
  const errs = state.errors?.[name];
  return errs ? <p className="field-error">{errs.join(" ")}</p> : null;
}

/** The form-level result line: an error in clay, a success in green. */
export function FormMessage({ state }: { state: FormState }) {
  if (!state.message) return null;
  return (
    <p role="status" className={`text-sm ${state.ok ? "text-accent dark:text-ink" : "text-primary"}`}>
      {state.message}
    </p>
  );
}
