import "server-only";
import type Stripe from "stripe";
import { eq } from "drizzle-orm";
import { PLAYER_TIERS, type PlayerTierId } from "@courtside/shared";
import { db } from "@/db";
import { playerProfiles } from "@/db/schema";
import { stripe } from "@/lib/stripe";

type Player = typeof playerProfiles.$inferSelect;
export type BillingInterval = "month" | "year";

/** The Stripe customer for a player, created on first use. */
export async function ensureCustomer(player: Player, email: string): Promise<string> {
  if (player.stripeCustomerId) return player.stripeCustomerId;
  const customer = await stripe!.customers.create(
    { email, name: player.displayName, metadata: { userId: player.userId } },
    { idempotencyKey: `player-customer-${player.userId}` },
  );
  await db.update(playerProfiles).set({ stripeCustomerId: customer.id }).where(eq(playerProfiles.userId, player.userId));
  return customer.id;
}

const lookupKey = (tier: PlayerTierId, interval: BillingInterval) => `courtside_${tier}_${interval}`;

/** The Stripe price for a paid tier. Created in Stripe the first time it's needed, so no dashboard setup. */
export async function priceFor(tier: Exclude<PlayerTierId, "qualis">, interval: BillingInterval): Promise<string> {
  const key = lookupKey(tier, interval);
  const found = await stripe!.prices.list({ lookup_keys: [key], active: true, limit: 1 });
  if (found.data[0]) return found.data[0].id;
  const t = PLAYER_TIERS[tier];
  const amount = interval === "month" ? t.monthlyPriceCents : t.annualPriceCents;
  if (amount === null) throw new Error(`${tier} has no ${interval} price`);
  const price = await stripe!.prices.create(
    {
      currency: "usd",
      unit_amount: amount,
      recurring: { interval },
      lookup_key: key,
      product_data: { name: `Courtside ${t.name}` },
      metadata: { tier },
    },
    { idempotencyKey: `price-${key}` },
  );
  return price.id;
}

const PAID_STATUSES: Stripe.Subscription.Status[] = ["active", "trialing", "past_due"];

/** Copy a subscription's state onto the player's row. The tier only stays paid while Stripe says it's live. */
export async function applySubscription(sub: Stripe.Subscription) {
  const userId = sub.metadata.userId;
  if (!userId) return;
  const tier = sub.items.data[0]?.price.metadata.tier as PlayerTierId | undefined;
  const live = PAID_STATUSES.includes(sub.status) && tier && tier in PLAYER_TIERS;
  await db
    .update(playerProfiles)
    .set({
      tier: live ? tier : "qualis",
      stripeSubscriptionId: live ? sub.id : null,
      subscriptionStatus: sub.status,
      trialEndsAt: sub.trial_end ? new Date(sub.trial_end * 1000) : undefined,
      updatedAt: new Date(),
    })
    .where(eq(playerProfiles.userId, userId));
}

/** Re-read the player's subscription from Stripe (in case a webhook was missed, e.g. in local dev). */
export async function refreshSubscription(player: Player) {
  if (!stripe || !player.stripeSubscriptionId) return;
  try {
    await applySubscription(await stripe.subscriptions.retrieve(player.stripeSubscriptionId));
  } catch (e) {
    console.error("[billing] refresh failed", e);
  }
}
