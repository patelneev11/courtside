"use client";

import { FormMessage, Errors } from "@/components/form";
import { Send } from "lucide-react";
import { useForm } from "@/lib/use-form";
import { sendNotification } from "./actions";

export function NotifyForm() {
  const { state, onSubmit, pending } = useForm(sendNotification);
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3" aria-busy={pending}>
      <div>
        <label htmlFor="message" className="label">Message to your students</label>
        <textarea id="message" name="message" rows={2} className="input" placeholder="Rain today: class moves to the indoor courts." />
        <Errors state={state} name="message" />
      </div>
      <button type="submit" disabled={pending} className="btn min-h-11 self-start">
        <Send size={16} strokeWidth={1.5} className="mr-2" aria-hidden />
        {pending ? "Sending…" : "Send notification"}
      </button>
      <FormMessage state={state} />
    </form>
  );
}
