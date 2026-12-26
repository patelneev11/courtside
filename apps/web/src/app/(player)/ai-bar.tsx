"use client";

import Link from "next/link";
import { ArrowUp, Sparkles } from "lucide-react";
import { useForm } from "@/lib/use-form";
import { FormMessage } from "@/components/form";
import { askFromHome } from "./actions";

const suggestions = [
  { label: "Find me a coach nearby", ask: "Find me a coach near me." },
  { label: "Which racket suits my game?", ask: "Based on my Player Card, what racket specs should I look at?" },
];

export function AiBar() {
  const { state, onSubmit, pending } = useForm(askFromHome);
  return (
    <div className="rounded-2xl border border-ink/10 bg-surface/75 p-4 transition-colors focus-within:border-primary/50 dark:border-accent/35 dark:bg-surface/65">
      <form onSubmit={onSubmit} className="flex items-center gap-3">
        <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary">
          <Sparkles size={17} strokeWidth={1.5} aria-hidden />
        </span>
        <label htmlFor="ai-bar" className="sr-only">Ask the AI Coach</label>
        <input
          id="ai-bar"
          name="message"
          required
          maxLength={2000}
          placeholder="Ask the AI Coach: book a lesson, make a drill, find gear…"
          className="min-w-0 flex-1 bg-transparent py-2 text-sm text-ink outline-none placeholder:text-muted"
        />
        <button type="submit" disabled={pending} aria-label="Ask" className="btn size-9 shrink-0 rounded-full p-0">
          <ArrowUp size={17} strokeWidth={1.5} aria-hidden />
        </button>
      </form>
      <div className="mt-3 flex flex-wrap gap-2 pl-12">
        {suggestions.map((s) => (
          <form key={s.label} onSubmit={onSubmit}>
            <input type="hidden" name="message" value={s.ask} />
            <button type="submit" disabled={pending} className="chip">{s.label}</button>
          </form>
        ))}
        <Link href="/ai-coach/drills" className="chip">Generate a drill</Link>
      </div>
      {pending && <p className="mt-2.5 pl-12 text-xs text-muted">The AI Coach is thinking…</p>}
      <div className="mt-2 pl-12"><FormMessage state={state} /></div>
    </div>
  );
}
