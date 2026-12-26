import Stripe from "stripe";
import { IntegrationError } from "../core/errors";

export interface StripeClientOptions {
  secretKey: string;
  timeoutMs?: number;
  allowLiveKey?: boolean;
}

export function createStripeClient({ secretKey, timeoutMs = 10_000, allowLiveKey = false }: StripeClientOptions): Stripe {
  const key = secretKey.trim();
  if (/^(sk|rk)_live_/.test(key) && !allowLiveKey) {
    throw new IntegrationError({
      provider: "stripe", code: "LIVE_KEY_REJECTED", userMessage: "This Stripe integration is configured for test mode.", retryable: false,
    });
  }
  if (!/^(sk|rk)_(test|live)_.+/.test(key)) {
    throw new IntegrationError({
      provider: "stripe", code: "AUTH", userMessage: "A Stripe secret or restricted key is required.", retryable: false,
    });
  }
  return new Stripe(key, { timeout: timeoutMs, maxNetworkRetries: 0 });
}
