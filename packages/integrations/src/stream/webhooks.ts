import { createHmac, timingSafeEqual } from "node:crypto";
import { IntegrationError } from "../core/errors";
import type { WebhookIdempotencyStore } from "../stripe/webhooks";
import { parseStreamVideo, type VideoAsset } from "./adapter";

const PROVIDER = "cloudflare-stream";

export interface StreamSignatureOptions {
  toleranceSeconds?: number;
  now?: () => number;
}

/** Checks the `Webhook-Signature` header against the raw request body and returns the video it describes. */
export function verifyStreamWebhook(
  payload: string | Buffer,
  signature: string,
  webhookSecret: string,
  { toleranceSeconds = 5 * 60, now = Date.now }: StreamSignatureOptions = {},
): VideoAsset {
  const fields = new Map(signature.split(",").map((part) => part.trim().split("=", 2) as [string, string]));
  const time = fields.get("time") ?? "";
  const provided = fields.get("sig1") ?? "";
  const expected = createHmac("sha256", webhookSecret).update(`${time}.`).update(payload).digest("hex");
  const valid = webhookSecret !== "" && /^\d+$/.test(time) && /^[a-f0-9]{64}$/.test(provided) &&
    timingSafeEqual(Buffer.from(provided), Buffer.from(expected)) &&
    Math.abs(now() / 1000 - Number(time)) <= toleranceSeconds;
  if (!valid) {
    throw new IntegrationError({ provider: PROVIDER, code: "WEBHOOK_SIGNATURE_INVALID", userMessage: "Bad signature", retryable: false, statusCode: 400 });
  }

  let body: unknown;
  try {
    body = JSON.parse(payload.toString());
  } catch {
    throw new IntegrationError({ provider: PROVIDER, code: "INVALID_REQUEST", userMessage: "Unreadable webhook payload", retryable: false, statusCode: 400 });
  }
  return parseStreamVideo(body);
}

export interface StreamWebhookHandlers {
  ready?: (video: VideoAsset) => void | Promise<void>;
  error?: (video: VideoAsset) => void | Promise<void>;
}

type StreamWebhookResult =
  | { status: 200; duplicate: boolean }
  | { status: 400 | 500; message: string };

export function createStreamWebhookHandler({ webhookSecret, idempotencyStore, handlers, ...signatureOptions }: StreamSignatureOptions & {
  webhookSecret: string;
  idempotencyStore: WebhookIdempotencyStore;
  handlers: StreamWebhookHandlers;
}) {
  return async (payload: string | Buffer, signature: string): Promise<StreamWebhookResult> => {
    let video: VideoAsset;
    try {
      video = verifyStreamWebhook(payload, signature, webhookSecret, signatureOptions);
    } catch (error) {
      if (error instanceof IntegrationError) return { status: 400, message: error.userMessage };
      throw error;
    }

    if (video.status !== "ready" && video.status !== "error") return { status: 200, duplicate: false };
    const handler = handlers[video.status];
    if (!handler) return { status: 200, duplicate: false };

    try {
      // Stream sends no event ID; a video reaches each final state once.
      const processed = await idempotencyStore.processOnce(`${PROVIDER}:${video.videoId}:${video.status}`, async () => {
        await handler(video);
      });
      return { status: 200, duplicate: !processed };
    } catch {
      return { status: 500, message: "Webhook processing failed" };
    }
  };
}
