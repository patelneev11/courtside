import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { InMemoryIdempotencyStore } from "../stripe/webhooks";
import { createStreamWebhookHandler, verifyStreamWebhook, type StreamWebhookHandlers } from "./webhooks";

const secret = "fixture-webhook-secret";
const time = 1_900_000_000;
const now = () => time * 1000;
const videoId = "ea95132c15732412d22c1476fa83f27a";
const payload = (state = "ready") => JSON.stringify({
  uid: videoId, readyToStream: state === "ready", creator: "player_1", meta: { purpose: "clip" },
  status: { state, ...(state === "error" && { errorReasonCode: "ERR_MALFORMED_VIDEO" }) },
});
const sign = (body: string, at = time, key = secret) => `time=${at},sig1=${createHmac("sha256", key).update(`${at}.${body}`).digest("hex")}`;
const setup = (handlers: StreamWebhookHandlers) =>
  createStreamWebhookHandler({ webhookSecret: secret, handlers, idempotencyStore: new InMemoryIdempotencyStore(), now });

describe("Cloudflare Stream webhooks", () => {
  it("matches a signature computed independently of this module", () => {
    // printf '1900000000.{"uid":"a","status":{"state":"ready"}}' | openssl dgst -sha256 -hmac fixture-webhook-secret
    const body = '{"uid":"a","status":{"state":"ready"}}';
    const signature = `time=${time},sig1=ca9ee6291835e94a19bd102429c0acf1e197dc1bd806de7940d55122b2568dc1`;
    expect(verifyStreamWebhook(Buffer.from(body), signature, secret, { now })).toEqual({ videoId: "a", status: "ready" });
  });

  it("rejects missing, malformed, stale, future, forged or modified signatures before dispatch", async () => {
    const ready = vi.fn();
    const handle = setup({ ready });
    const body = payload();
    for (const [sent, signature] of [
      [body, ""], [body, "time=abc,sig1=zz"], [body, sign(body, time - 301)], [body, sign(body, time + 301)],
      [body, sign(body, time, "wrong")], [body.replace("player_1", "player_2"), sign(body)],
    ]) {
      await expect(handle(sent, signature)).resolves.toEqual({ status: 400, message: "Bad signature" });
    }
    expect(() => verifyStreamWebhook(body, sign(body, time, ""), "", { now })).toThrow(expect.objectContaining({ code: "WEBHOOK_SIGNATURE_INVALID" }));
    expect(ready).not.toHaveBeenCalled();
  });

  it("dispatches final states once each", async () => {
    const ready = vi.fn();
    const error = vi.fn();
    const handle = setup({ ready, error });
    await expect(handle(payload(), sign(payload()))).resolves.toEqual({ status: 200, duplicate: false });
    await expect(handle(payload(), sign(payload()))).resolves.toEqual({ status: 200, duplicate: true });
    await expect(handle(payload("error"), sign(payload("error")))).resolves.toEqual({ status: 200, duplicate: false });
    await expect(handle(payload("inprogress"), sign(payload("inprogress")))).resolves.toEqual({ status: 200, duplicate: false });
    expect(ready).toHaveBeenCalledExactlyOnceWith({ videoId, status: "ready", purpose: "clip", ownerId: "player_1" });
    expect(error).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ status: "error", errorCode: "ERR_MALFORMED_VIDEO" }));
  });

  it("leaves a failed handler retryable and rejects signed unreadable bodies", async () => {
    const ready = vi.fn().mockRejectedValueOnce(new Error("private")).mockResolvedValue(undefined);
    const handle = setup({ ready });
    await expect(handle(payload(), sign(payload()))).resolves.toEqual({ status: 500, message: "Webhook processing failed" });
    await expect(handle(payload(), sign(payload()))).resolves.toEqual({ status: 200, duplicate: false });
    await expect(handle("nope", sign("nope"))).resolves.toEqual({ status: 400, message: "Unreadable webhook payload" });
  });
});
