"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import type { FormState } from "./forms";

/**
 * Like useActionState, but submits through onSubmit so React doesn't reset the form.
 * That keeps what the coach typed when the server returns validation errors.
 */
export function useForm(action: (prev: FormState, fd: FormData) => Promise<FormState>) {
  const [state, run, pending] = useActionState(action, {});
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => run(fd));
  };
  return { state, onSubmit, pending };
}
