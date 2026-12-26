import { PgDialect } from "drizzle-orm/pg-core";
import Stripe from "stripe";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "../../apps/web/src/app/api/stripe/webhook/route";
import { bookings, playerProfiles } from "../../apps/web/src/db/schema";

const { update, set, where } = vi.hoisted(() => ({
  update: vi.fn(),
  set: vi.fn(),
  where: vi.fn(),
}));

vi.mock("@/db", () => ({ db: { update } }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/stripe", async () => {
  const { default: sdk } = await import("stripe");
  return { stripe: { webhooks: sdk.webhooks } };
});

const secret = "offline-webhook-secret";
const session = {
  id: "cs_fixture",
  mode: "payment",
  payment_status: "paid",
  metadata: { bookingId: "booking-fixture" },
};
const payload = JSON.stringify({
  id: "evt_checkout_fixture",
  type: "checkout.session.completed",
  data: { object: session },
});
const subscriptionPayload = JSON.stringify({
  id: "evt_subscription_fixture",
  type: "customer.subscription.updated",
  data: {
    object: {
      id: "sub_fixture",
      status: "active",
      metadata: { userId: "player-fixture" },
      items: { data: [{ price: { metadata: { tier: "masters" } } }] },
    },
  },
});

function signature(body: string, signingSecret = secret) {
  return Stripe.webhooks.generateTestHeaderString({ payload: body, secret: signingSecret });
}

function deliver(body: string, header?: string) {
  return POST(new Request("http://localhost/api/stripe/webhook", {
    method: "POST",
    headers: header === undefined ? {} : { "stripe-signature": header },
    body,
  }));
}

describe("Stripe webhook handler", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", secret);
    update.mockReturnValue({ set });
    set.mockReturnValue({ where });
    where.mockResolvedValue(undefined);
  });

  afterEach(() => vi.unstubAllEnvs());

  it.each([
    { label: "missing", header: () => undefined },
    { label: "invalid", header: () => signature(payload, "different-fixture-secret") },
  ])("rejects a $label signature with 400 and no writes", async ({ header }) => {
    const response = await deliver(payload, header());
    expect(response.status).toBe(400);
    expect(update).not.toHaveBeenCalled();
  });

  it("applies a verified subscription update and returns 200", async () => {
    const response = await deliver(subscriptionPayload, signature(subscriptionPayload));
    expect(response.status).toBe(200);
    expect(update).toHaveBeenCalledExactlyOnceWith(playerProfiles);
    expect(set).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      tier: "masters",
      stripeSubscriptionId: "sub_fixture",
      subscriptionStatus: "active",
    }));
    const query = new PgDialect().sqlToQuery(where.mock.calls[0][0]);
    expect(query.params).toEqual(["player-fixture"]);
  });

  it("acknowledges duplicate verified deliveries and repeats only the same scoped booking overwrite", async () => {
    const header = signature(payload);
    expect((await deliver(payload, header)).status).toBe(200);
    expect((await deliver(payload, header)).status).toBe(200);
    expect(update.mock.calls).toEqual([[bookings], [bookings]]);
    expect(set.mock.calls).toEqual([[{ status: "paid" }], [{ status: "paid" }]]);
    const dialect = new PgDialect();
    const queries = where.mock.calls.map(([condition]) => dialect.sqlToQuery(condition));
    expect(queries).toHaveLength(2);
    expect(queries[0]).toEqual(queries[1]);
    expect(queries[0].params).toEqual([session.metadata.bookingId, session.id]);
  });
});
