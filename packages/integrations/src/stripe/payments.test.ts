import { beforeEach, describe, expect, it, vi } from "vitest";
import { createStripeClient } from "./client";
import { StripePaymentsAdapter } from "./payments";

const checkout = {
  amountCents: 2_001,
  currency: "usd",
  description: "Court booking",
  successUrl: "https://example.test/confirmed",
  cancelUrl: "https://example.test/book",
  idempotencyKey: "booking_1",
  metadata: { bookingId: "booking_1" },
};

describe("StripePaymentsAdapter", () => {
  let stripe: ReturnType<typeof createStripeClient>;
  let adapter: StripePaymentsAdapter;

  beforeEach(() => {
    stripe = createStripeClient({ secretKey: "sk_test_unit" });
    adapter = new StripePaymentsAdapter(stripe, { retry: { sleep: async () => {} } });
  });

  it("creates an idempotent destination Checkout Session with an integer fee", async () => {
    const create = vi.spyOn(stripe.checkout.sessions, "create").mockResolvedValue({
      id: "cs_test_1", url: "https://checkout.stripe.test/cs_test_1",
    } as never);
    await expect(adapter.createBookingCheckoutSession({
      ...checkout, customerId: "cus_1", destinationAccountId: "acct_1", applicationFeeCents: 41,
    })).resolves.toEqual({ checkoutSessionId: "cs_test_1", checkoutUrl: "https://checkout.stripe.test/cs_test_1" });
    expect(create).toHaveBeenCalledWith({
      mode: "payment",
      line_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: 2_001, product_data: { name: "Court booking" } } }],
      success_url: checkout.successUrl, cancel_url: checkout.cancelUrl, metadata: checkout.metadata, customer: "cus_1",
      payment_intent_data: { transfer_data: { destination: "acct_1" }, application_fee_amount: 41 },
    }, { idempotencyKey: "booking_1" });
  });

  it("splits odd and even totals exactly and uses a stable key for each share", async () => {
    const create = vi.spyOn(stripe.checkout.sessions, "create").mockResolvedValue({ id: "cs_test_1", url: "https://example.test" } as never);
    const { amountCents, ...details } = checkout;
    const split = await adapter.createSplitPaymentLinks({ ...details, totalCents: amountCents, splitCount: 2 });
    expect(split.map((share) => share.amountCents)).toEqual([1_001, 1_000]);
    expect(split.reduce((total, share) => total + share.amountCents, 0)).toBe(amountCents);
    expect(create.mock.calls.map(([params, options]) => [params?.line_items?.[0]?.price_data?.unit_amount, options?.idempotencyKey]))
      .toEqual([[1_001, "booking_1:split:1"], [1_000, "booking_1:split:2"]]);
    expect(create.mock.calls[0]?.[0]?.payment_intent_data).toBeUndefined();
    const even = await adapter.createSplitPaymentLinks({ ...details, totalCents: 2_000, splitCount: 2, idempotencyKey: "booking_2" });
    expect(even.map((share) => share.amountCents)).toEqual([1_000, 1_000]);
  });

  it("rejects invalid charges, fee combinations, zero-share splits and blank keys", async () => {
    const create = vi.spyOn(stripe.checkout.sessions, "create");
    for (const input of [
      { amountCents: 1.2 },
      { amountCents: 0 },
      { applicationFeeCents: 1 },
      { destinationAccountId: "acct_1", applicationFeeCents: 2_002 },
      { idempotencyKey: "" },
    ]) {
      await expect(adapter.createBookingCheckoutSession({ ...checkout, ...input })).rejects.toMatchObject({ code: "INVALID_REQUEST" });
    }
    await expect(adapter.createSplitPaymentLinks({ ...checkout, totalCents: 1, splitCount: 2 })).rejects.toMatchObject({ code: "INVALID_REQUEST" });
    await expect(adapter.createSplitPaymentLinks({ ...checkout, totalCents: 2_001, splitCount: 0 })).rejects.toMatchObject({ code: "INVALID_REQUEST" });
    expect(create).not.toHaveBeenCalled();
  });

  it("creates a setup intent and detaches methods without returning raw provider objects", async () => {
    const setup = vi.spyOn(stripe.setupIntents, "create").mockResolvedValue({ id: "seti_1", client_secret: "example" } as never);
    const detach = vi.spyOn(stripe.paymentMethods, "detach").mockResolvedValue({ id: "pm_1", card: {} } as never);
    await expect(adapter.createSetupIntent({ customerId: "cus_1", idempotencyKey: "setup" })).resolves.toEqual({ setupIntentId: "seti_1" });
    expect(setup).toHaveBeenCalledWith({ customer: "cus_1", allowed_payment_method_types: ["card"], usage: "off_session" }, { idempotencyKey: "setup" });
    await expect(adapter.detachPaymentMethod("pm_1", "detach")).resolves.toEqual({ paymentMethodId: "pm_1" });
    expect(detach).toHaveBeenCalledWith("pm_1", {}, { idempotencyKey: "detach" });
  });

  it("lists saved cards across pages and returns only normalized summaries", async () => {
    const list = vi.spyOn(stripe.paymentMethods, "list")
      .mockResolvedValueOnce({ has_more: true, data: [{
        id: "pm_1", card: { brand: "visa", last4: "4242", exp_month: 1, exp_year: 2050, fingerprint: "private" },
      }] } as never)
      .mockResolvedValueOnce({ has_more: false, data: [{ id: "pm_not_card" }] } as never)
      .mockResolvedValueOnce({ has_more: false, data: [] } as never);
    await expect(adapter.listSavedPaymentMethods("cus_1")).resolves.toEqual([
      { paymentMethodId: "pm_1", brand: "visa", last4: "4242", expMonth: 1, expYear: 2050 },
    ]);
    expect(list).toHaveBeenNthCalledWith(2, { customer: "cus_1", type: "card", limit: 100, starting_after: "pm_1" });
    await expect(adapter.listSavedPaymentMethods("cus_empty")).resolves.toEqual([]);
  });

  it("issues idempotent full and partial refunds and rejects invalid amounts", async () => {
    const refund = vi.spyOn(stripe.refunds, "create").mockResolvedValue({ id: "re_1" } as never);
    await expect(adapter.createRefund({ paymentIntentId: "pi_1", idempotencyKey: "full" })).resolves.toEqual({ refundId: "re_1" });
    await expect(adapter.createRefund({ paymentIntentId: "pi_2", idempotencyKey: "partial", amountCents: 501 })).resolves.toEqual({ refundId: "re_1" });
    expect(refund).toHaveBeenNthCalledWith(1, { payment_intent: "pi_1", amount: undefined }, { idempotencyKey: "full" });
    expect(refund).toHaveBeenNthCalledWith(2, { payment_intent: "pi_2", amount: 501 }, { idempotencyKey: "partial" });
    await expect(adapter.createRefund({ paymentIntentId: "pi_3", idempotencyKey: "invalid", amountCents: -1 })).rejects.toMatchObject({ code: "INVALID_REQUEST" });
    expect(refund).toHaveBeenCalledTimes(2);
  });

  it("retries transient failures with the original key and safely wraps permanent failures", async () => {
    const create = vi.spyOn(stripe.checkout.sessions, "create")
      .mockRejectedValueOnce({ type: "StripeConnectionError" })
      .mockRejectedValueOnce({ type: "StripeInvalidRequestError", statusCode: 400, message: "sk_test_private" });
    await expect(adapter.createBookingCheckoutSession(checkout)).rejects.toMatchObject({
      provider: "stripe", code: "INVALID_REQUEST", statusCode: 400, retryable: false,
      message: "The service could not accept this request.", cause: undefined,
    });
    expect(create.mock.calls.map(([, options]) => options?.idempotencyKey)).toEqual(["booking_1", "booking_1"]);
  });
});
