import Stripe from "stripe";
import { describe, expect, it } from "vitest";
import { createStripeClient } from "./client";

describe("createStripeClient", () => {
  it.each(["sk_test_example", "rk_test_example"])("accepts test keys and leaves retries to the adapter", (secretKey) => {
    const client = createStripeClient({ secretKey, timeoutMs: 1_234 });
    expect(client).toBeInstanceOf(Stripe);
    expect(client.getApiField("timeout")).toBe(1_234);
    expect(client.getApiField("maxNetworkRetries")).toBe(0);
  });

  it.each(["sk_live_example", "rk_live_example"])("rejects live keys unless explicitly allowed", (secretKey) => {
    expect(() => createStripeClient({ secretKey: ` ${secretKey} ` })).toThrow(expect.objectContaining({
      code: "LIVE_KEY_REJECTED", retryable: false,
    }));
    expect(createStripeClient({ secretKey, allowLiveKey: true })).toBeInstanceOf(Stripe);
  });

  it.each(["", "pk_test_example"])("rejects missing or invalid key types", (secretKey) => {
    expect(() => createStripeClient({ secretKey })).toThrow(expect.objectContaining({ code: "AUTH" }));
  });
});
