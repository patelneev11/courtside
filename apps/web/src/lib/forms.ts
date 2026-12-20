import type { z } from "zod";

export type FormState = { errors?: Record<string, string[]>; message?: string; ok?: boolean };

export const isUuid = (v: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

export const str = (fd: FormData, key: string) => String(fd.get(key) ?? "");

/** "45" or "45.50" dollars -> cents. Returns NaN for anything else so validation rejects it. */
export function dollarsToCents(value: string): number {
  const v = value.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(v)) return NaN;
  return Math.round(Number(v) * 100);
}

export const centsToDollars = (cents: number) => (cents / 100).toFixed(2);

export function fieldErrors(error: z.ZodError): FormState {
  const errors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    (errors[key] ??= []).push(issue.message);
  }
  return { errors };
}
