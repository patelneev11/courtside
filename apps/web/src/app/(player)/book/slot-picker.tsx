"use client";

import { useState } from "react";
import { useForm } from "@/lib/use-form";
import { FormMessage } from "@/components/form";
import { formatDate, formatTime } from "@/lib/format";
import type { FormState } from "@/lib/forms";

export interface Day {
  date: string;
  times: { time: string; note?: string; disabled?: boolean }[];
}

/** Pick a day, then a time, then pay. Used for lessons (many times a day) and classes (one). */
export function SlotPicker({
  days,
  hidden,
  action,
  cta,
}: {
  days: Day[];
  hidden: Record<string, string>;
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  cta: string;
}) {
  const { state, onSubmit, pending } = useForm(action);
  const [date, setDate] = useState(days[0]?.date ?? "");
  const [time, setTime] = useState("");
  const day = days.find((d) => d.date === date);

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <input type="hidden" name="date" value={date} />
      <div>
        <p className="eyebrow mb-2">Day</p>
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {days.map((d) => (
            <button
              key={d.date}
              type="button"
              aria-pressed={d.date === date}
              onClick={() => { setDate(d.date); setTime(""); }}
              className="chip shrink-0"
            >
              {formatDate(d.date)}
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className="eyebrow mb-2">Time</p>
        <div className="flex flex-wrap gap-2">
          {day?.times.map((t) => (
            <label key={t.time} className={`chip ${t.disabled ? "pointer-events-none opacity-40" : "cursor-pointer"}`}>
              <input type="radio" name="time" value={t.time} checked={time === t.time} disabled={t.disabled} onChange={() => setTime(t.time)} required className="sr-only" />
              <span className="font-mono">{formatTime(t.time)}</span>
              {t.note && <span className="text-xs opacity-80">{t.note}</span>}
            </label>
          ))}
        </div>
      </div>
      <FormMessage state={state} />
      <button type="submit" disabled={pending || !time} className="btn">{pending ? "Starting checkout…" : cta}</button>
    </form>
  );
}
