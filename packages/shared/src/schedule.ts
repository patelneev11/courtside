// Date helpers for recurring classes. Dates are "YYYY-MM-DD" strings in the coach's timezone.

export interface Recurrence {
  daysOfWeek: number[]; // 0 = Sunday
  startsOn: string;
  endsOn: string | null;
}

/** 0 = Sunday. Parses as UTC so the result does not depend on the machine's timezone. */
export function dayOfWeekOf(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

export function occursOn(r: Recurrence, date: string): boolean {
  if (date < r.startsOn) return false;
  if (r.endsOn !== null && date > r.endsOn) return false;
  return r.daysOfWeek.includes(dayOfWeekOf(date));
}

/** Today's date in the given IANA timezone. */
export function todayIn(timezone: string, now: Date = new Date()): string {
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(now);
}

/** The 7 dates of the Sunday-to-Saturday week containing `date`. */
export function weekOf(date: string): string[] {
  const start = new Date(`${date}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - start.getUTCDay());
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start);
    d.setUTCDate(start.getUTCDate() + i);
    return d.toISOString().slice(0, 10);
  });
}

export const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
