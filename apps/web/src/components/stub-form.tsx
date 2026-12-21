"use client";

import type { ReactNode } from "react";
import { useForm } from "@/lib/use-form";
import { FormMessage } from "@/components/form";
import type { FormState } from "@/lib/forms";

/** A form posting to a placeholder server action; shows its "not connected yet" reply. */
export function StubForm({
  action,
  children,
  className = "",
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  children: ReactNode;
  className?: string;
}) {
  const { state, onSubmit, pending } = useForm(action);
  return (
    <form onSubmit={onSubmit} className={className} aria-busy={pending}>
      {children}
      <div className="mt-2"><FormMessage state={state} /></div>
    </form>
  );
}
