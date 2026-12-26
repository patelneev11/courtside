import { describe, expect, it, vi } from "vitest";
import { createTwilioSmsAdapter } from "./twilio";

const config = {
  accountSid: `AC${"0".repeat(32)}`, authToken: "fixture-token", from: "+12025550100",
};
const messagingServiceSid = `MG${"1".repeat(32)}`;
const sms = { to: "+12025550101", body: "Court booked", optIn: { optedIn: true } };
const fixture = { sid: "SMfixture", status: "queued" };
const retry = { maxAttempts: 2, sleep: async () => {} };

describe("Twilio SMS adapter", () => {
  it("sends opted-in SMS using a verified A2P campaign", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json(fixture));
    const checkOptIn = vi.fn(async () => true);
    const verifyA2p10Dlc = vi.fn(async () => true);
    const adapter = createTwilioSmsAdapter({ ...config, fetch, checkOptIn, verifyA2p10Dlc, requireA2p10Dlc: true });
    const input = { ...sms, a2p10Dlc: { campaignId: "fixture-campaign" } };

    await expect(adapter.sendSms(input)).resolves.toEqual({ id: fixture.sid, status: fixture.status });
    expect(checkOptIn).toHaveBeenCalledWith(sms.to);
    expect(verifyA2p10Dlc).toHaveBeenCalledWith(input);
    expect(fetch).toHaveBeenCalledWith(
      `https://api.twilio.com/2010-04-01/Accounts/${config.accountSid}/Messages.json`,
      expect.objectContaining({
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${config.accountSid}:${config.authToken}`).toString("base64")}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        signal: expect.any(AbortSignal),
      }),
    );
    expect(String(fetch.mock.calls[0][1]?.body)).toBe("To=%2B12025550101&Body=Court+booked&From=%2B12025550100");
  });

  it("uses a Messaging Service for MMS and encodes each media URL", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json(fixture));
    const adapter = createTwilioSmsAdapter({ ...config, messagingServiceSid, requireA2p10Dlc: true, fetch });
    const mediaUrls = ["https://example.test/one.png", "https://example.test/two.mp4"];

    await expect(adapter.sendMms({ ...sms, mediaUrls })).resolves.toEqual({ id: fixture.sid, status: fixture.status });
    const body = new URLSearchParams(String(fetch.mock.calls[0][1]?.body));
    expect(body.get("MessagingServiceSid")).toBe(messagingServiceSid);
    expect(body.has("From")).toBe(false);
    expect(body.getAll("MediaUrl")).toEqual(mediaUrls);
  });

  it("blocks both missing consent and a denied opt-in check without invoking fallback", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const checkOptIn = vi.fn(async () => false);
    const fallback = vi.fn();
    const adapter = createTwilioSmsAdapter({ ...config, fetch, checkOptIn, fallback });

    await expect(adapter.sendSms({ ...sms, optIn: { optedIn: false } })).rejects.toMatchObject({ code: "OPT_OUT", retryable: false });
    expect(checkOptIn).not.toHaveBeenCalled();
    await expect(adapter.sendSms(sms)).rejects.toMatchObject({ code: "OPT_OUT", retryable: false });
    expect(checkOptIn).toHaveBeenCalledWith(sms.to);
    expect(fetch).not.toHaveBeenCalled();
    expect(fallback).not.toHaveBeenCalled();
  });

  it("blocks missing A2P registration or denial by the configured compliance hook", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const verifyA2p10Dlc = vi.fn(async () => false);
    const adapter = createTwilioSmsAdapter({ ...config, fetch, verifyA2p10Dlc, requireA2p10Dlc: true });

    await expect(adapter.sendSms(sms)).rejects.toMatchObject({ code: "COMPLIANCE_BLOCKED", retryable: false });
    expect(verifyA2p10Dlc).not.toHaveBeenCalled();
    await expect(adapter.sendSms({ ...sms, a2p10Dlc: { campaignId: "fixture" } }))
      .rejects.toMatchObject({ code: "COMPLIANCE_BLOCKED", retryable: false });
    expect(verifyA2p10Dlc).toHaveBeenCalledOnce();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects invalid phone numbers, blank body, and absent or insecure MMS media", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const adapter = createTwilioSmsAdapter({ ...config, fetch });

    await expect(adapter.sendSms({ ...sms, to: "2025550101" })).rejects.toMatchObject({ code: "INVALID_REQUEST" });
    await expect(adapter.sendSms({ ...sms, body: " " })).rejects.toMatchObject({ code: "INVALID_REQUEST" });
    for (const mediaUrls of [[], ["http://example.test/media"], ["https://user:pass@example.test/media"], ["invalid"]]) {
      await expect(adapter.sendMms({ ...sms, mediaUrls })).rejects.toMatchObject({ code: "INVALID_REQUEST" });
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it("retries a rate-limited send and falls back after the attempt budget is exhausted", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(async () => new Response(null, { status: 429 }));
    const fallback = vi.fn(async () => ({ id: "fallback", status: "queued" }));
    const adapter = createTwilioSmsAdapter({ ...config, fetch, retry, fallback });

    await expect(adapter.sendSms(sms)).resolves.toEqual({ id: "fallback", status: "queued" });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fallback).toHaveBeenCalledWith(sms, expect.objectContaining({ code: "RATE_LIMITED" }));
  });

  it("aborts a timed-out send without risking a duplicate Twilio message", async () => {
    vi.useFakeTimers();
    try {
      const abort = vi.fn();
      const fetch = vi.fn<typeof globalThis.fetch>(async (_, init) => {
        init?.signal?.addEventListener("abort", abort);
        return new Promise(() => {});
      });
      const fallback = vi.fn();
      const adapter = createTwilioSmsAdapter({ ...config, fetch, retry, timeoutMs: 5, fallback });
      const assertion = expect(adapter.sendSms(sms)).rejects.toMatchObject({ code: "TIMEOUT" });
      await vi.advanceTimersByTimeAsync(5);
      await assertion;
      expect(abort).toHaveBeenCalledOnce();
      expect(fetch).toHaveBeenCalledOnce();
      expect(fallback).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("blocks native fetch by default and permits explicit live configuration", () => {
    expect(() => createTwilioSmsAdapter(config)).toThrow(expect.objectContaining({ code: "LIVE_KEY_REJECTED" }));
    expect(() => createTwilioSmsAdapter({ ...config, fetch: globalThis.fetch }))
      .toThrow(expect.objectContaining({ code: "LIVE_KEY_REJECTED" }));
    expect(createTwilioSmsAdapter({ ...config, allowLive: true })).toBeDefined();
  });
});
