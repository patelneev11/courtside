import { IntegrationError, normalizeIntegrationError } from "../core/errors";
import { executeExternalCall, withRetry, type ExternalCallOptions } from "../core/resilience";

const PROVIDER = "cloudflare-stream";
const API_BASE = "https://api.cloudflare.com/client/v4";

export const VIDEO_PURPOSES = ["tutorial", "feedback", "clip"] as const;
export type VideoPurpose = (typeof VIDEO_PURPOSES)[number];
export type VideoStatus = "pending" | "processing" | "ready" | "error";

export interface DirectUploadInput {
  purpose: VideoPurpose;
  ownerId: string;
  /** Longer videos are rejected by the provider. Callers pass the tier limit where one applies. */
  maxDurationSeconds: number;
  name?: string;
  /** How long the upload URL stays usable. */
  expiresInSeconds?: number;
}

export interface DirectUpload {
  videoId: string;
  /** One-time URL: the client POSTs multipart form data with a `file` field (200 MB limit). */
  uploadUrl: string;
  expiresAt: string;
}

export interface VideoAsset {
  videoId: string;
  status: VideoStatus;
  purpose?: VideoPurpose;
  ownerId?: string;
  durationSeconds?: number;
  errorCode?: string;
}

export type Playback =
  | { available: true; videoId: string; hlsUrl: string; dashUrl: string; iframeUrl: string; thumbnailUrl: string; expiresAt: string }
  | { available: false; videoId: string; reason: "processing" | "failed" | "unavailable"; userMessage: string };

export interface VideoAdapter {
  createDirectUpload(input: DirectUploadInput): Promise<DirectUpload>;
  getVideo(videoId: string): Promise<VideoAsset>;
  /** Signs a short-lived URL for anyone who asks: check that the viewer may watch the video first. */
  getPlayback(videoId: string, options?: { expiresInSeconds?: number }): Promise<Playback>;
}

export interface CloudflareStreamOptions extends ExternalCallOptions {
  accountId: string;
  apiToken: string;
  /** The `<code>` in customer-<code>.cloudflarestream.com. */
  customerCode: string;
  fetch?: typeof fetch;
  now?: () => number;
}

function invalidRequest(userMessage: string): never {
  throw new IntegrationError({ provider: PROVIDER, code: "INVALID_REQUEST", userMessage, retryable: false, statusCode: 400 });
}

function unexpectedResponse(): never {
  throw new IntegrationError({ provider: PROVIDER, code: "PROVIDER_ERROR", userMessage: "The video service returned an unexpected response.", retryable: false });
}

function validateRange(value: number, field: string, min: number, max: number) {
  if (!Number.isInteger(value) || value < min || value > max) invalidRequest(`${field} must be a whole number from ${min} to ${max}.`);
}

function validateVideoId(videoId: string) {
  if (!/^[a-f0-9]{32}$/.test(videoId)) invalidRequest("A valid video ID is required.");
}

/** Maps the video object shared by the Stream API and its webhooks. */
export function parseStreamVideo(value: unknown): VideoAsset {
  const video = value as {
    uid?: unknown; readyToStream?: unknown; duration?: unknown; creator?: unknown;
    status?: { state?: unknown; errorReasonCode?: unknown }; meta?: { purpose?: unknown };
  } | null;
  const state = video?.status?.state;
  if (typeof video?.uid !== "string" || typeof state !== "string") unexpectedResponse();

  const purpose = VIDEO_PURPOSES.find((candidate) => candidate === video.meta?.purpose);
  const errorCode = video.status?.errorReasonCode;
  return {
    videoId: video.uid,
    status: state === "error" ? "error"
      : state === "ready" || video.readyToStream === true ? "ready"
      : state === "pendingupload" ? "pending" : "processing",
    ...(purpose && { purpose }),
    ...(typeof video.creator === "string" && video.creator && { ownerId: video.creator }),
    ...(typeof video.duration === "number" && video.duration >= 0 && { durationSeconds: video.duration }),
    ...(state === "error" && typeof errorCode === "string" && errorCode && { errorCode }),
  };
}

export class CloudflareStreamAdapter implements VideoAdapter {
  readonly #apiToken: string;
  readonly #accountId: string;
  readonly #customerCode: string;
  readonly #fetch: typeof fetch;
  readonly #now: () => number;
  readonly #call: ExternalCallOptions;

  constructor({ accountId, apiToken, customerCode, fetch: fetchImpl = fetch, now = Date.now, timeoutMs, retry }: CloudflareStreamOptions) {
    if (!apiToken.trim() || !/^[a-zA-Z0-9]+$/.test(accountId) || !/^[a-z0-9]+$/.test(customerCode)) {
      throw new IntegrationError({ provider: PROVIDER, code: "AUTH", userMessage: "The video service is not configured.", retryable: false });
    }
    this.#apiToken = apiToken.trim();
    this.#accountId = accountId;
    this.#customerCode = customerCode;
    this.#fetch = fetchImpl;
    this.#now = now;
    this.#call = { timeoutMs, retry };
  }

  async createDirectUpload({ purpose, ownerId, maxDurationSeconds, name, expiresInSeconds = 30 * 60 }: DirectUploadInput): Promise<DirectUpload> {
    if (!VIDEO_PURPOSES.includes(purpose)) invalidRequest("A valid video purpose is required.");
    if (!ownerId.trim()) invalidRequest("A video owner is required.");
    validateRange(maxDurationSeconds, "maxDurationSeconds", 1, 36_000);
    // Cloudflare requires the expiry to be more than 2 minutes ahead.
    validateRange(expiresInSeconds, "expiresInSeconds", 2 * 60 + 1, 6 * 60 * 60);

    const expiresAt = new Date(this.#now() + expiresInSeconds * 1000).toISOString();
    const body = {
      maxDurationSeconds,
      expiry: expiresAt,
      requireSignedURLs: true,
      creator: ownerId,
      meta: { purpose, ...(name && { name }) },
    };
    // Not idempotent: each accepted request reserves storage minutes, so only a rate-limit rejection is safe to repeat.
    const outcome = await withRetry(async () => {
      try {
        return { result: await this.#request("/direct_upload", body, { ...this.#call, retry: { maxAttempts: 1 } }) };
      } catch (error) {
        const failure = normalizeIntegrationError(PROVIDER, error);
        if (failure.code === "RATE_LIMITED") throw failure;
        return { failure };
      }
    }, this.#call.retry);
    if ("failure" in outcome) throw outcome.failure;

    const { uid, uploadURL } = (outcome.result ?? {}) as { uid?: unknown; uploadURL?: unknown };
    if (typeof uid !== "string" || typeof uploadURL !== "string") unexpectedResponse();
    return { videoId: uid, uploadUrl: uploadURL, expiresAt };
  }

  async getVideo(videoId: string): Promise<VideoAsset> {
    validateVideoId(videoId);
    return parseStreamVideo(await this.#request(`/${videoId}`));
  }

  async getPlayback(videoId: string, { expiresInSeconds = 60 * 60 }: { expiresInSeconds?: number } = {}): Promise<Playback> {
    validateVideoId(videoId);
    validateRange(expiresInSeconds, "expiresInSeconds", 60, 24 * 60 * 60);
    try {
      const { status } = await this.getVideo(videoId);
      if (status === "error") {
        return { available: false, videoId, reason: "failed", userMessage: "This video could not be processed. Please upload it again." };
      }
      if (status !== "ready") {
        return { available: false, videoId, reason: "processing", userMessage: "This video is still processing. Check back shortly." };
      }

      const exp = Math.floor(this.#now() / 1000) + expiresInSeconds;
      const { token } = (await this.#request(`/${videoId}/token`, { exp }) ?? {}) as { token?: unknown };
      if (typeof token !== "string" || !token) unexpectedResponse();
      const base = `https://customer-${this.#customerCode}.cloudflarestream.com/${encodeURIComponent(token)}`;
      return {
        available: true,
        videoId,
        hlsUrl: `${base}/manifest/video.m3u8`,
        dashUrl: `${base}/manifest/video.mpd`,
        iframeUrl: `${base}/iframe`,
        thumbnailUrl: `${base}/thumbnails/thumbnail.jpg`,
        expiresAt: new Date(exp * 1000).toISOString(),
      };
    } catch (error) {
      if (!(error instanceof IntegrationError) || !error.retryable) throw error;
      return { available: false, videoId, reason: "unavailable", userMessage: "Video playback is temporarily unavailable. Try again shortly." };
    }
  }

  #request(path: string, body?: object, options: ExternalCallOptions = this.#call): Promise<unknown> {
    return executeExternalCall(PROVIDER, async (signal) => {
      let response: Response;
      let payload: { success?: unknown; result?: unknown } | null;
      try {
        response = await this.#fetch(`${API_BASE}/accounts/${this.#accountId}/stream${path}`, {
          method: body ? "POST" : "GET",
          headers: { Authorization: `Bearer ${this.#apiToken}`, ...(body && { "Content-Type": "application/json" }) },
          body: body && JSON.stringify(body),
          signal,
        });
        if (!response.ok) throw normalizeIntegrationError(PROVIDER, { status: response.status });
        payload = await response.json() as typeof payload;
      } catch (error) {
        if (error instanceof IntegrationError) throw error;
        if (error instanceof SyntaxError) unexpectedResponse();
        throw new IntegrationError({ provider: PROVIDER, code: "NETWORK", userMessage: "The service could not be reached.", retryable: true });
      }
      if (payload?.success !== true) unexpectedResponse();
      return payload.result;
    }, options);
  }
}
