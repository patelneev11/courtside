import { IntegrationError } from "../core/errors";
import { executeExternalCall, type ExternalCallOptions } from "../core/resilience";

export function invalidRequest(userMessage: string): never {
  throw new IntegrationError({ provider: "stripe", code: "INVALID_REQUEST", userMessage, retryable: false });
}

export function validateCents(cents: number, field: string, minimum = 1): void {
  if (!Number.isSafeInteger(cents) || cents < minimum) {
    invalidRequest(`${field} must be an integer amount in cents of at least ${minimum}.`);
  }
}

export function validateIdempotencyKey(key: string): void {
  if (!key.trim() || key.length > 255) invalidRequest("A valid Stripe idempotency key is required.");
}

export function stripeCall<T>(call: () => Promise<T>, options: ExternalCallOptions, retryable = true): Promise<T> {
  return executeExternalCall("stripe", call, retryable ? options : { ...options, retry: { maxAttempts: 1 } });
}
