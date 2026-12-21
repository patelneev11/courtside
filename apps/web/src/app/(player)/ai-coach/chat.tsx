"use client";

import { useEffect, useOptimistic, useRef, startTransition, useActionState, type FormEvent } from "react";
import { ArrowUp, Sparkles, Trash2 } from "lucide-react";
import { FormMessage } from "@/components/form";
import { clearChat, sendChatMessage } from "../actions";

interface Msg {
  id: string;
  role: "user" | "assistant";
  content: string;
}

export function Chat({ messages, firstName }: { messages: Msg[]; firstName: string }) {
  const [state, run, pending] = useActionState(sendChatMessage, {});
  // Show the player's message right away while the coach answers.
  const [shown, addShown] = useOptimistic(messages, (cur, text: string) => [...cur, { id: "pending", role: "user" as const, content: text }]);
  const end = useRef<HTMLDivElement>(null);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [shown.length, pending]);

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const text = String(fd.get("message") ?? "").trim();
    if (!text) return;
    e.currentTarget.reset();
    startTransition(() => {
      addShown(text);
      run(fd);
    });
  };

  return (
    <div className="panel flex h-[70dvh] flex-col p-0">
      <div className="flex-1 overflow-y-auto p-5">
        {shown.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-muted">
            <Sparkles size={28} strokeWidth={1.5} className="text-primary" aria-hidden />
            <p className="font-medium text-ink">Hi {firstName}, what are you working on?</p>
            <p className="max-w-sm text-sm">Ask about technique, tactics, training or gear. I can also find coaches near you.</p>
          </div>
        )}
        <ul className="flex flex-col gap-3">
          {shown.map((m) => (
            <li key={m.id} className={`max-w-[85%] whitespace-pre-line rounded-2xl px-4 py-2.5 ${m.role === "user" ? "self-end bg-primary text-white" : "self-start bg-surface"}`}>
              {m.content}
            </li>
          ))}
          {pending && (
            <li className="self-start rounded-2xl bg-surface px-4 py-2.5 text-muted" aria-live="polite">
              <span className="inline-flex gap-1"><span className="animate-pulse">●</span><span className="animate-pulse [animation-delay:150ms]">●</span><span className="animate-pulse [animation-delay:300ms]">●</span></span>
            </li>
          )}
        </ul>
        <div ref={end} />
      </div>
      <div className="border-t border-ink/10 p-3">
        <div className="mb-2 px-1"><FormMessage state={state} /></div>
        <form ref={form} onSubmit={onSubmit} className="flex items-center gap-2">
          <label htmlFor="message" className="sr-only">Message</label>
          <input id="message" name="message" required maxLength={2000} autoComplete="off" placeholder="Ask the AI Coach…" className="input flex-1 rounded-full" />
          <button type="submit" disabled={pending} aria-label="Send" className="btn size-10 shrink-0 rounded-full p-0">
            <ArrowUp size={18} strokeWidth={1.5} aria-hidden />
          </button>
          {messages.length > 0 && (
            <button type="button" onClick={() => startTransition(() => clearChat())} aria-label="Clear chat" title="Clear chat" className="btn-quiet size-10 shrink-0 rounded-full p-0 text-muted">
              <Trash2 size={16} strokeWidth={1.5} aria-hidden />
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
