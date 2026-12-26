import { describe, expect, it, vi } from "vitest";
import { createOneSignalPushAdapter } from "./onesignal";

const config = { appId: "fixture-app", apiKey: "os_v2_app_fixture" };
const content = { title: "Court update", body: "Rain delay" };
const input = { ...content, recipientIds: ["fixture-subscription"] };
const fixture = { id: "fixture-notification" };

describe("OneSignal push adapter", () => {
  it.each([
    [input, "include_subscription_ids", ["fixture-subscription"]],
    [{ ...content, segments: ["Class group"] }, "included_segments", ["Class group"]],
  ] as const)("sends a push for the requested audience", async (audience, key, values) => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json(fixture));
    const adapter = createOneSignalPushAdapter({ ...config, fetch });

    await expect(adapter.sendPush(audience)).resolves.toEqual(fixture);
    expect(fetch).toHaveBeenCalledWith("https://api.onesignal.com/notifications", expect.objectContaining({
      method: "POST",
      headers: { Authorization: `Key ${config.apiKey}`, "Content-Type": "application/json" },
      signal: expect.any(AbortSignal),
    }));
    expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toEqual({
      app_id: config.appId, target_channel: "push", [key]: values, idempotency_key: expect.any(String),
      headings: { en: content.title }, contents: { en: content.body },
    });
  });

  it("accepts an empty notification ID when no subscribers match the audience", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValue(Response.json({ id: "", errors: ["All included players are not subscribed"] }));
    const fallback = vi.fn();
    const adapter = createOneSignalPushAdapter({ ...config, fetch, fallback });

    await expect(adapter.sendPush(input)).resolves.toEqual({ id: "" });
    expect(fallback).not.toHaveBeenCalled();
  });

  it("rejects missing or conflicting audience and blank content", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const fallback = vi.fn();
    const adapter = createOneSignalPushAdapter({ ...config, fetch, fallback });
    for (const invalid of [content, { ...input, segments: ["All"] }, { ...content, segments: [" "] },
      { ...input, title: "" }, { ...input, body: " " }]) {
      await expect(adapter.sendPush(invalid)).rejects.toMatchObject({ code: "INVALID_REQUEST" });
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
      const adapter = createOneSignalPushAdapter({ ...config, fetch, timeoutMs: 5, retry: { sleep: async () => {} } });

      const assertion = expect(adapter.sendPush(input)).resolves.toEqual(fixture);
      await vi.advanceTimersByTimeAsync(5);
      await assertion;
      expect(abort).toHaveBeenCalledOnce();
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(fetch.mock.calls[0][1]?.body).toBe(fetch.mock.calls[1][1]?.body);
    } finally {
      vi.useRealTimers();
    }
  });

  it("falls back on provider failure but not on authentication failure", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 500 }))
      .mockResolvedValueOnce(new Response(null, { status: 401 }));
    const fallback = vi.fn(async () => ({ id: "fallback" }));
    const adapter = createOneSignalPushAdapter({ ...config, fetch, fallback, retry: { maxAttempts: 1 } });

    await expect(adapter.sendPush(input)).resolves.toEqual({ id: "fallback" });
    expect(fallback).toHaveBeenCalledWith(input, expect.objectContaining({ code: "PROVIDER_ERROR", statusCode: 500 }));
    await expect(adapter.sendPush(input)).rejects.toMatchObject({ code: "AUTH" });
    expect(fallback).toHaveBeenCalledOnce();
  });

  it("blocks native fetch by default", () => {
    expect(() => createOneSignalPushAdapter(config)).toThrow(expect.objectContaining({ code: "LIVE_KEY_REJECTED" }));
    expect(createOneSignalPushAdapter({ ...config, allowLive: true })).toBeDefined();
  });
});
