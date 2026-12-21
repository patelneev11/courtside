import Link from "next/link";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { playerProfiles } from "@/db/schema";
import { CreditCard } from "lucide-react";
import { PLAYER_TIERS } from "@courtside/shared";
import { requirePlayer } from "@/lib/dal";
import { stripe } from "@/lib/stripe";
import { applyCheckoutSession } from "@/lib/booking";
import { refreshSubscription } from "@/lib/billing";
import { formatDate } from "@/lib/format";
import { Empty, PageHeader, Panel } from "@/components/ui";
import { ManageBilling, TierPicker } from "./tier-picker";

async function savedCards(customerId: string | null) {
  if (!stripe || !customerId) return [];
  try {
    const list = await stripe.paymentMethods.list({ customer: customerId, type: "card", limit: 5 });
    return list.data.map((pm) => ({ id: pm.id, brand: pm.card?.brand ?? "card", last4: pm.card?.last4 ?? "", exp: `${pm.card?.exp_month}/${pm.card?.exp_year}` }));
  } catch (e) {
    console.error("[billing] cards", e);
    return [];
  }
}

export default async function MembershipPage({ searchParams }: PageProps<"/profile/membership">) {
  let { profile } = await requirePlayer();
  const { session_id } = await searchParams;

  // Back from Stripe Checkout: apply the new subscription now rather than waiting for the webhook.
  if (stripe && typeof session_id === "string" && session_id.startsWith("cs_")) {
    const session = await stripe.checkout.sessions.retrieve(session_id);
    if (session.customer && session.customer === profile.stripeCustomerId) await applyCheckoutSession(session);
  } else {
    await refreshSubscription(profile);
  }
  // requirePlayer is cached for this request, so read the row again after the update above.
  profile = (await db.query.playerProfiles.findFirst({ where: eq(playerProfiles.userId, profile.userId) }))!;

  const cards = await savedCards(profile.stripeCustomerId);
  const current = PLAYER_TIERS[profile.tier];

  return (
    <>
      <Link href="/profile" className="text-sm text-muted hover:text-ink">← Profile</Link>
      <PageHeader eyebrow="Membership & billing" title={current.name}>
        {profile.stripeSubscriptionId && <ManageBilling />}
      </PageHeader>
      <div className="flex flex-col gap-4">
        {profile.subscriptionStatus === "trialing" && profile.trialEndsAt && (
          <p className="rounded-xl bg-primary/10 px-4 py-3 text-sm font-medium text-primary">
            Free trial until {formatDate(profile.trialEndsAt.toISOString().slice(0, 10))}. You won’t be charged before then.
          </p>
        )}
        {profile.subscriptionStatus === "past_due" && (
          <p className="rounded-xl bg-primary/10 px-4 py-3 text-sm font-medium text-primary">Your last payment didn’t go through. Update your card to keep your plan.</p>
        )}
        {!stripe ? (
          <Empty>Payments aren’t set up yet.</Empty>
        ) : (
          <TierPicker current={profile.tier} subscribed={Boolean(profile.stripeSubscriptionId)} trialUsed={Boolean(profile.trialEndsAt)} />
        )}
        <Panel title="Saved payment methods">
          {cards.length === 0 ? (
            <Empty>No saved cards yet. Cards you pay with are saved by Stripe.</Empty>
          ) : (
            <ul className="flex flex-col gap-2">
              {cards.map((c) => (
                <li key={c.id} className="flex items-center gap-3 rounded-xl bg-surface px-4 py-3">
                  <CreditCard size={18} strokeWidth={1.5} aria-hidden />
                  <span className="capitalize">{c.brand}</span>
                  <span className="font-mono">•••• {c.last4}</span>
                  <span className="ml-auto font-mono text-sm text-muted">{c.exp}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
