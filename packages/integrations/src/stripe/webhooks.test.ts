import type Stripe from "stripe";
import { describe, expect, it, vi } from "vitest";
import { createStripeClient } from "./client";
import { createStripeWebhookHandler, InMemoryIdempotencyStore, verifyStripeWebhook, type StripeWebhookHandlers } from "./webhooks";

const stripe = createStripeClient({ secretKey: "sk_test_unit" });
const secret = "whsec_unit";
const payload = (type: Stripe.Event.Type = "checkout.session.completed", id = "evt_1", livemode = false) =>
  JSON.stringify({ id, type, livemode, data: { object: { id: "obj_1" } } });
const sign = (payload: string) => stripe.webhooks.generateTestHeaderString({ payload, secret });
const setup = (handlers: StripeWebhookHandlers, idempotencyStore = new InMemoryIdempotencyStore()) =>
  createStripeWebhookHandler({ stripe, webhookSecret: secret, handlers, idempotencyStore });

describe("Stripe webhooks", () => {
  it("verifies raw signed payloads and rejects missing, stale or modified signatures before dispatch", async () => {
    const body = payload();
    const checkout = vi.fn();
    const store = new InMemoryIdempotencyStore();
    const processOnce = vi.spyOn(store, "processOnce");
    const handle = setup({ "checkout.session.completed": checkout }, store);
    expect(verifyStripeWebhook(stripe, Buffer.from(body), sign(body), secret)).toMatchObject({ id: "evt_1" });
    expect(() => verifyStripeWebhook(stripe, body, "", secret)).toThrow(expect.objectContaining({ code: "WEBHOOK_SIGNATURE_INVALID" }));
    const stale = stripe.webhooks.generateTestHeaderString({ payload: body, secret, timestamp: 1 });
    await expect(handle(body, stale)).resolves.toEqual({ status: 400, message: "Bad signature" });
    await expect(handle(body.replace("obj_1", "obj_2"), sign(body))).resolves.toEqual({ status: 400, message: "Bad signature" });
    await expect(handle("", "")).resolves.toEqual({ status: 400, message: "Bad signature" });
    expect(checkout).not.toHaveBeenCalled();
    expect(processOnce).not.toHaveBeenCalled();
  });

  it("skips repeated deliveries and checks signatures even on previously processed IDs", async () => {
    const body = payload();
    const signature = sign(body);
    const checkout = vi.fn();
    const handle = setup({ "checkout.session.completed": checkout });
    await expect(handle(body, signature)).resolves.toEqual({ status: 200, duplicate: false });
    await expect(handle(body, signature)).resolves.toEqual({ status: 200, duplicate: true });
    await expect(handle(body, "")).resolves.toEqual({ status: 400, message: "Bad signature" });
    expect(checkout).toHaveBeenCalledExactlyOnceWith(JSON.parse(body));
  });

  it("runs a single handler for concurrent deliveries", async () => {
    const body = payload();
    const signature = sign(body);
    let resolve!: () => void;
    const promise = new Promise<void>((done) => { resolve = done; });
    const checkout = vi.fn(() => promise);
    const handle = setup({ "checkout.session.completed": checkout });
    const first = handle(body, signature);
    const duplicate = handle(body, signature);
    resolve();
    expect(await Promise.all([first, duplicate])).toEqual([
      { status: 200, duplicate: false }, { status: 200, duplicate: true },
    ]);
    expect(checkout).toHaveBeenCalledOnce();
  });

  it("does not mark a failed handler as processed and retries subsequent deliveries", async () => {
    const body = payload();
    const signature = sign(body);
    const checkout = vi.fn().mockRejectedValueOnce(new Error("whsec_private")).mockResolvedValue(undefined);
    const handle = setup({ "checkout.session.completed": checkout });
    const expected = { status: 500, message: "Webhook processing failed" };
    expect(await Promise.all([handle(body, signature), handle(body, signature)])).toEqual([expected, expected]);
    await expect(handle(body, signature)).resolves.toEqual({ status: 200, duplicate: false });
    await expect(handle(body, signature)).resolves.toEqual({ status: 200, duplicate: true });
    expect(checkout).toHaveBeenCalledTimes(2);
  });

  it.each([
    "checkout.session.async_payment_succeeded",
    "customer.subscription.created",
    "customer.subscription.updated",
    "customer.subscription.deleted",
    "account.updated",
    "payout.paid",
    "payout.failed",
    "payment_intent.payment_failed",
  ] as const)("dispatches the signed %s event", async (type) => {
    const body = payload(type);
    const handler = vi.fn();
    const handle = setup({ [type]: handler });
    await expect(handle(body, sign(body))).resolves.toEqual({ status: 200, duplicate: false });
    expect(handler).toHaveBeenCalledExactlyOnceWith(JSON.parse(body));
  });

  it("acknowledges unhandled events and rejects signed live events without dispatching", async () => {
    const checkout = vi.fn();
    const store = new InMemoryIdempotencyStore();
    const processOnce = vi.spyOn(store, "processOnce");
    const handle = setup({ "checkout.session.completed": checkout }, store);
    const ignored = payload("customer.created");
    const live = payload("checkout.session.completed", "evt_live", true);
    await expect(handle(ignored, sign(ignored))).resolves.toEqual({ status: 200, duplicate: false });
    await expect(handle(live, sign(live))).resolves.toEqual({ status: 400, message: "Live events are not accepted" });
    expect(checkout).not.toHaveBeenCalled();
    expect(processOnce).not.toHaveBeenCalled();
  });
});
