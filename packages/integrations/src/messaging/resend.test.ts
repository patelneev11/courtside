import { describe, expect, it, vi } from "vitest";
import { createResendEmailAdapter } from "./resend";

const config = { from: "Courtside <team@example.test>", apiKey: "re_fixture" };
const input = { to: "player@example.test", subject: "Court booked", text: "See you there." };
const fixture = { id: "fixture-email" };

describe("Resend email adapter", () => {
  it.each([
    [input, { ...input, to: [input.to] }],
    [{ to: [input.to, "coach@example.test"], subject: input.subject, html: "<p>See you there.</p>" },
      { to: [input.to, "coach@example.test"], subject: input.subject, html: "<p>See you there.</p>" }],
  ] as const)("sends email with single or multiple recipients", async (email, payload) => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json(fixture));
    const adapter = createResendEmailAdapter({ ...config, fetch });

    await expect(adapter.sendEmail(email)).resolves.toEqual(fixture);
    expect(fetch).toHaveBeenCalledWith("https://api.resend.com/emails", expect.objectContaining({
      method: "POST", signal: expect.any(AbortSignal),
      headers: { Authorization: `Bearer ${config.apiKey}`, "Content-Type": "application/json", "Idempotency-Key": expect.any(String) },
    }));
    expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toEqual({ from: config.from, ...payload });
  });

  it("rejects invalid or missing recipients, subject and content", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const fallback = vi.fn();
    const adapter = createResendEmailAdapter({ ...config, fetch, fallback });
    for (const invalid of [{ ...input, to: [] }, { ...input, to: [input.to, "invalid"] }, { ...input, subject: "" },
      { ...input, text: " " }]) {
      await expect(adapter.sendEmail(invalid)).rejects.toMatchObject({ code: "INVALID_REQUEST" });
    }
    expect(fetch).not.toHaveBeenCalled();
    expect(fallback).not.toHaveBeenCalled();
  });

  it("aborts and retries a timeout with the same idempotency key", async () => {
    vi.useFakeTimers();
    try {
      const abort = vi.fn();
      const fetch = vi.fn<typeof globalThis.fetch>().mockImplementationOnce(async (_, init) => {
        init?.signal?.addEventListener("abort", abort);
        return new Promise(() => {});
      }).mockResolvedValueOnce(Response.json(fixture));
      const adapter = createResendEmailAdapter({ ...config, fetch, timeoutMs: 5, retry: { sleep: async () => {} } });

      const assertion = expect(adapter.sendEmail(input)).resolves.toEqual(fixture);
      await vi.advanceTimersByTimeAsync(5);
      await assertion;
      expect(abort).toHaveBeenCalledOnce();
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(fetch.mock.calls[0][1]?.headers).toEqual(fetch.mock.calls[1][1]?.headers);
    } finally {
      vi.useRealTimers();
    }
  });

  it("falls back on malformed success bodies or exhausted network failures without leaking errors", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(new Response("invalid JSON"))
      .mockRejectedValueOnce(new TypeError("socket failed: re_fixture"));
    const fallback = vi.fn(async () => ({ id: "fallback" }));
    const adapter = createResendEmailAdapter({ ...config, fetch, fallback, retry: { maxAttempts: 1 } });

    await expect(adapter.sendEmail(input)).resolves.toEqual({ id: "fallback" });
    expect(fallback).toHaveBeenNthCalledWith(1, input, expect.objectContaining({ code: "PROVIDER_ERROR" }));
    await expect(adapter.sendEmail(input)).resolves.toEqual({ id: "fallback" });
    expect(fallback).toHaveBeenNthCalledWith(2, input, expect.objectContaining({
      code: "NETWORK", message: "The service could not be reached.", cause: undefined,
    }));
  });

  it("blocks native fetch by default", () => {
    expect(() => createResendEmailAdapter(config)).toThrow(expect.objectContaining({ code: "LIVE_KEY_REJECTED" }));
    expect(createResendEmailAdapter({ ...config, allowLive: true })).toBeDefined();
  });
});
