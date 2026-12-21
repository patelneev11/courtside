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
    <div className="panel bg-surface/60">
      <form onSubmit={onSubmit} className="flex items-center gap-2">
        <Sparkles size={20} strokeWidth={1.5} className="shrink-0 text-primary" aria-hidden />
        <label htmlFor="ai-bar" className="sr-only">Ask the AI Coach</label>
        <input
          id="ai-bar"
          name="message"
          required
          maxLength={2000}
          placeholder="Ask the AI Coach: book a lesson, make a drill, find gear…"
          className="min-w-0 flex-1 bg-transparent py-2 outline-none placeholder:text-muted"
        />
        <button type="submit" disabled={pending} aria-label="Ask" className="btn size-9 shrink-0 rounded-full p-0">
          <ArrowUp size={18} strokeWidth={1.5} aria-hidden />
        </button>
      </form>
      <div className="mt-3 flex flex-wrap gap-2">
        {suggestions.map((s) => (
          <form key={s.label} onSubmit={onSubmit}>
            <input type="hidden" name="message" value={s.ask} />
            <button type="submit" disabled={pending} className="chip bg-bg">{s.label}</button>
          </form>
        ))}
        <Link href="/ai-coach/drills" className="chip bg-bg">Generate a drill</Link>
      </div>
      {pending && <p className="mt-2 text-sm text-muted">The AI Coach is thinking…</p>}
      <div className="mt-2"><FormMessage state={state} /></div>
    </div>
  );
}
