"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { PLAYER_TIERS, PLAYER_TIER_ORDER, type PlayerTierId } from "@courtside/shared";
import { formatUsd } from "@/lib/format";
import { useForm } from "@/lib/use-form";
import { FormMessage } from "@/components/form";
import { openBillingPortal, startMembership } from "../../actions";

// What each tier adds, from the spec's pricing table.
const PERKS: Record<PlayerTierId, string[]> = {
  qualis: ["Book courts, lessons & classes", "Chat with booked coaches", "3 AI analyses a month", "8% booking fee"],
  masters: ["Expanded AI toolkit: drills, workouts, playstyle, gear", "Weather & court alerts", "Text the AI Coach (25 SMS/mo)", "1.5% booking fee"],
  grandSlam: ["Unlimited AI analyses", "Priority access to classes & peak courts", "Calendar sync", "No booking fee", "1 month free"],
};

export function TierPicker({ current, subscribed, trialUsed }: { current: PlayerTierId; subscribed: boolean; trialUsed: boolean }) {
  const [interval, setInterval] = useState<"month" | "year">("month");
  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-2 self-start rounded-full bg-surface p-1">
        {(["month", "year"] as const).map((i) => (
          <button key={i} type="button" aria-pressed={interval === i} onClick={() => setInterval(i)} className={`rounded-full px-4 py-1.5 text-sm font-medium ${interval === i ? "bg-bg shadow-sm" : "text-muted"}`}>
            {i === "month" ? "Monthly" : "Yearly"}
          </button>
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {PLAYER_TIER_ORDER.map((id) => {
          const t = PLAYER_TIERS[id];
          const price = interval === "month" ? t.monthlyPriceCents : (t.annualPriceCents ?? 0);
          const isCurrent = id === current;
          return (
            <section key={id} className={`panel flex flex-col gap-4 ${isCurrent ? "border-primary ring-1 ring-primary" : ""}`}>
              <div>
                <h2 className="font-semibold">{t.name}</h2>
                <p className="mt-1">
                  <span className="font-mono text-2xl font-semibold">{price === 0 ? "Free" : formatUsd(price)}</span>
                  {price > 0 && <span className="text-sm text-muted">/{interval === "month" ? "mo" : "yr"}</span>}
                </p>
              </div>
              <ul className="flex flex-1 flex-col gap-2 text-sm">
                {PERKS[id].filter((p) => !(p === "1 month free" && trialUsed)).map((p) => (
                  <li key={p} className="flex gap-2"><Check size={16} strokeWidth={1.5} className="mt-0.5 shrink-0 text-accent dark:text-primary" aria-hidden />{p}</li>
                ))}
              </ul>
              {isCurrent ? (
                <p className="text-center text-sm font-medium text-muted">Your plan</p>
              ) : id === "qualis" || subscribed ? (
                // Downgrades and plan changes go through Stripe's billing portal.
                subscribed ? <ManageBilling label={id === "qualis" ? "Cancel plan" : "Switch plan"} /> : null
              ) : (
                <form action={startMembership}>
                  <input type="hidden" name="tier" value={id} />
                  <input type="hidden" name="interval" value={interval} />
                  <button type="submit" className="btn w-full">
                    {t.freeTrialDays > 0 && !trialUsed ? "Start free month" : `Get ${t.name}`}
                  </button>
                </form>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}

export function ManageBilling({ label = "Manage billing" }: { label?: string }) {
  const { state, onSubmit, pending } = useForm(openBillingPortal);
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-1">
      <button type="submit" disabled={pending} className="btn-quiet w-full">{label}</button>
      <FormMessage state={state} />
    </form>
  );
}
