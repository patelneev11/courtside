import { describe, expect, it, vi } from "vitest";
import { CloudflareStreamAdapter, parseStreamVideo, type DirectUploadInput } from "./adapter";

const videoId = "ea95132c15732412d22c1476fa83f27a";
const now = Date.parse("2030-01-01T00:00:00Z");
const ok = (result: unknown) => Response.json({ success: true, errors: [], messages: [], result });
const video = (state = "ready") => ok({ uid: videoId, readyToStream: state === "ready", duration: 12.5, creator: "coach_1", meta: { purpose: "tutorial" }, status: { state } });
const upload = () => ok({ uid: videoId, uploadURL: "https://upload.videodelivery.net/fixture" });
const input: DirectUploadInput = { purpose: "feedback", ownerId: "player_1", maxDurationSeconds: 300, name: "Serve" };

function setup(...responses: (Response | Error)[]) {
  const fetch = vi.fn<typeof globalThis.fetch>(async () => {
    const next = responses.shift();
    if (!next) throw new Error("No fixture left");
    if (next instanceof Error) throw next;
    return next;
  });
  const adapter = new CloudflareStreamAdapter({
    accountId: "acct123", apiToken: "token_fixture", customerCode: "abc123", fetch, now: () => now,
    retry: { maxAttempts: 3, sleep: async () => {} },
  });
  return { adapter, fetch };
}
const status = (code: number) => new Response("provider detail token_fixture", { status: code });

describe("CloudflareStreamAdapter", () => {
  it.each(["tutorial", "feedback", "clip"] as const)("creates a private direct upload URL for a %s", async (purpose) => {
    const { adapter, fetch } = setup(upload());
    await expect(adapter.createDirectUpload({ ...input, purpose })).resolves.toEqual({
      videoId, uploadUrl: "https://upload.videodelivery.net/fixture", expiresAt: "2030-01-01T00:30:00.000Z",
    });
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("https://api.cloudflare.com/client/v4/accounts/acct123/stream/direct_upload");
    expect(init).toMatchObject({ method: "POST", headers: { Authorization: "Bearer token_fixture" } });
    expect(JSON.parse(init!.body as string)).toEqual({
      maxDurationSeconds: 300, expiry: "2030-01-01T00:30:00.000Z", requireSignedURLs: true, creator: "player_1", meta: { purpose, name: "Serve" },
    });
  });

  it("accepts an upload expiry just over 2 minutes", async () => {
    await expect(setup(upload()).adapter.createDirectUpload({ ...input, expiresInSeconds: 121 })).resolves.toMatchObject({ expiresAt: "2030-01-01T00:02:01.000Z" });
  });

  it("repeats a direct upload only after a rate limit", async () => {
    const limited = setup(status(429), upload());
    await expect(limited.adapter.createDirectUpload(input)).resolves.toMatchObject({ videoId });
    expect(limited.fetch).toHaveBeenCalledTimes(2);
    for (const failure of [status(503), new TypeError("fetch failed")]) {
      const { adapter, fetch } = setup(failure, upload());
      await expect(adapter.createDirectUpload(input)).rejects.toMatchObject({ retryable: true });
      expect(fetch).toHaveBeenCalledOnce();
    }
  });

  it.each([
    [{ ownerId: " " }], [{ maxDurationSeconds: 0 }], [{ maxDurationSeconds: 1.5 }], [{ expiresInSeconds: 120 }], [{ purpose: "other" as "clip" }],
  ])("rejects invalid upload input %j without calling the provider", async (override) => {
    const { adapter, fetch } = setup();
    await expect(adapter.createDirectUpload({ ...input, ...override })).rejects.toMatchObject({ code: "INVALID_REQUEST" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("retries transient reads and reports user-safe errors", async () => {
    const recovered = setup(new TypeError("fetch failed"), status(500), video());
    await expect(recovered.adapter.getVideo(videoId)).resolves.toEqual({ videoId, status: "ready", purpose: "tutorial", ownerId: "coach_1", durationSeconds: 12.5 });
    expect(recovered.fetch).toHaveBeenCalledTimes(3);

    for (const [response, code] of [[status(401), "AUTH"], [status(404), "INVALID_REQUEST"], [new Response("<html>"), "PROVIDER_ERROR"], [Response.json({ success: false }), "PROVIDER_ERROR"]] as const) {
      const { adapter, fetch } = setup(response);
      const error = await adapter.getVideo(videoId).catch((e: unknown) => e);
      expect(error).toMatchObject({ provider: "cloudflare-stream", code, retryable: false });
      expect(String(error)).not.toContain("token_fixture");
      expect(fetch).toHaveBeenCalledOnce();
    }
  });

  it("times out a hung request and aborts it", async () => {
    const signals: AbortSignal[] = [];
    const adapter = new CloudflareStreamAdapter({
      accountId: "acct123", apiToken: "token_fixture", customerCode: "abc123", timeoutMs: 5, retry: { maxAttempts: 2, sleep: async () => {} },
      fetch: (_url, init) => { signals.push(init!.signal!); return new Promise(() => {}); },
    });
    await expect(adapter.getVideo(videoId)).rejects.toMatchObject({ code: "TIMEOUT" });
    expect(signals.map((signal) => signal.aborted)).toEqual([true, true]);
  });

  it("builds signed playback URLs", async () => {
    const { adapter, fetch } = setup(video(), ok({ token: "signed.jwt.token" }));
    const base = "https://customer-abc123.cloudflarestream.com/signed.jwt.token";
    await expect(adapter.getPlayback(videoId)).resolves.toEqual({
      available: true, videoId, hlsUrl: `${base}/manifest/video.m3u8`, dashUrl: `${base}/manifest/video.mpd`,
      iframeUrl: `${base}/iframe`, thumbnailUrl: `${base}/thumbnails/thumbnail.jpg`, expiresAt: "2030-01-01T01:00:00.000Z",
    });
    expect(fetch.mock.calls[1][0]).toContain(`/stream/${videoId}/token`);
    expect(JSON.parse(fetch.mock.calls[1][1]!.body as string)).toEqual({ exp: now / 1000 + 3600 });
  });

  it("falls back while processing, after failure and during outages, but surfaces configuration errors", async () => {
    await expect(setup(video("inprogress")).adapter.getPlayback(videoId)).resolves.toMatchObject({ available: false, reason: "processing" });
    await expect(setup(video("error")).adapter.getPlayback(videoId)).resolves.toMatchObject({ available: false, reason: "failed" });
    await expect(setup(video(), status(503), status(503), status(503)).adapter.getPlayback(videoId)).resolves.toMatchObject({ available: false, reason: "unavailable" });
    await expect(setup(status(403)).adapter.getPlayback(videoId)).rejects.toMatchObject({ code: "AUTH" });
  });

  it("rejects unsafe IDs and missing configuration", async () => {
    await expect(setup().adapter.getVideo("../accounts")).rejects.toMatchObject({ code: "INVALID_REQUEST" });
    expect(() => new CloudflareStreamAdapter({ accountId: "acct123", apiToken: " ", customerCode: "abc123" })).toThrow(expect.objectContaining({ code: "AUTH" }));
  });

  it("maps provider states", () => {
    const parse = (state: string) => parseStreamVideo({ uid: videoId, duration: -1, status: { state } });
    expect(parse("pendingupload")).toEqual({ videoId, status: "pending" });
    expect(parse("queued").status).toBe("processing");
    expect(() => parseStreamVideo({})).toThrow(expect.objectContaining({ code: "PROVIDER_ERROR" }));
  });
});
