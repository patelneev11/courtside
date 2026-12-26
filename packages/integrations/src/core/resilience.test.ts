import { describe, expect, it, vi } from "vitest";
import { IntegrationError, redactSecrets } from "./errors";
import { executeExternalCall, withRetry, withTimeout } from "./resilience";

describe("external calls", () => {
  it("returns the value of a completed call", async () => {
    await expect(withTimeout("provider", 100, async () => "ready")).resolves.toBe("ready");
  });

  it("aborts and reports a timed out call", async () => {
    vi.useFakeTimers();
    try {
      const abort = vi.fn();
      const result = withTimeout("provider", 100, (signal) => {
        signal.addEventListener("abort", abort);
        return new Promise(() => {});
      });
      const assertion = expect(result).rejects.toMatchObject({ provider: "provider", code: "TIMEOUT", retryable: true });
      await vi.advanceTimersByTimeAsync(100);
      await assertion;
      expect(abort).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });

  it("retries normalized transient failures with capped exponential jitter", async () => {
    const call = vi.fn()
      .mockRejectedValueOnce({ statusCode: 429 })
      .mockRejectedValueOnce({ code: "ECONNRESET" })
      .mockRejectedValueOnce({ statusCode: 503 })
      .mockResolvedValueOnce("ready");
    const sleep = vi.fn(async () => {});
    await expect(executeExternalCall("provider", call, {
      retry: { maxAttempts: 4, baseDelayMs: 100, maxDelayMs: 250, sleep, random: () => 0.5 },
    })).resolves.toBe("ready");
    expect(sleep.mock.calls).toEqual([[75], [150], [188]]);
    expect(call).toHaveBeenCalledTimes(4);
  });

  it("stops when the retry budget is exhausted", async () => {
    const error = new IntegrationError({ provider: "provider", code: "NETWORK", userMessage: "Disconnected", retryable: true });
    const call = vi.fn().mockRejectedValue(error);
    await expect(withRetry(call, { maxAttempts: 2, sleep: async () => {} })).rejects.toBe(error);
    expect(call).toHaveBeenCalledTimes(2);
  });

  it("recognizes Stripe transport deadlines and only retries conflicts for a request still in flight", async () => {
    const timeout = vi.fn().mockRejectedValue({ type: "StripeConnectionError", detail: { code: "ETIMEDOUT" } });
    await expect(executeExternalCall("stripe", timeout, { retry: { maxAttempts: 1 } }))
      .rejects.toMatchObject({ code: "TIMEOUT", retryable: true });
    const conflict = vi.fn()
      .mockRejectedValueOnce({ statusCode: 409, code: "idempotency_key_in_use" })
      .mockRejectedValue({ statusCode: 409, type: "StripeIdempotencyError" });
    await expect(executeExternalCall("stripe", conflict, { retry: { sleep: async () => {} } }))
      .rejects.toMatchObject({ code: "INVALID_REQUEST", retryable: false });
    expect(conflict).toHaveBeenCalledTimes(2);
  });

  it("does not retry non-retryable failures or expose provider details", async () => {
    const call = vi.fn().mockRejectedValue({ statusCode: 401, message: "Bad authentication: sk_test_example" });
    const sleep = vi.fn();
    await expect(executeExternalCall("provider", call, { retry: { sleep } })).rejects.toMatchObject({
      code: "AUTH", retryable: false, statusCode: 401, userMessage: "The service could not be authenticated.", cause: undefined,
    });
    expect(call).toHaveBeenCalledOnce();
    expect(sleep).not.toHaveBeenCalled();
  });

  it("redacts secrets from messages and string or Error causes", () => {
    const message = "Bad keys: sk_test_example, rk_live_example, whsec_example";
    const redacted = "Bad keys: [REDACTED SECRET], [REDACTED SECRET], [REDACTED SECRET]";
    expect(redactSecrets(message)).toBe(redacted);
    expect(redactSecrets("")).toBe("");
    const options = { provider: "provider", code: "AUTH", userMessage: message, retryable: false } as const;
    expect(new IntegrationError({ ...options, cause: message })).toMatchObject({ message: redacted, cause: redacted });
    expect(new IntegrationError({ ...options, cause: new Error(message) }).cause).toMatchObject({ message: redacted });
  });

  it("redacts messaging and Maps credentials", () => {
    const keys = ["re_fixture-01", "AIzaFixture-02", "os_v2_app_fixture-03", `AC${"ab".repeat(16)}`, `SK${"09".repeat(16)}`];
    const message = keys.join(", ");
    const redacted = keys.map(() => "[REDACTED SECRET]").join(", ");
    expect(redactSecrets(message)).toBe(redacted);
    expect(new IntegrationError({
      provider: "fixture", code: "AUTH", userMessage: "Authentication failed.", retryable: false, cause: new Error(message),
    }).cause).toMatchObject({ message: redacted });
  });
});
