import { randomUUID } from "node:crypto";
import { IntegrationError } from "../core/errors";
import { createJsonRequest, invalidRequest, invalidResponse, responseRecord, withProviderFallback, type HttpAdapterOptions } from "../core/http";
import type { PushAdapter, PushFallback } from "./types";

const provider = "onesignal";

export interface OneSignalPushConfig extends HttpAdapterOptions {
  appId: string;
  apiKey: string;
  fallback?: PushFallback;
}

export function createOneSignalPushAdapter(config: OneSignalPushConfig): PushAdapter {
  const request = createJsonRequest(provider, config);
  const { appId, apiKey, fallback } = config;
  if (!appId.trim() || !apiKey.trim()) {
    throw new IntegrationError({
      provider, code: "AUTH", userMessage: "OneSignal app credentials are required.", retryable: false,
    });
  }

  return {
    async sendPush(input) {
      const { recipientIds, segments, title, body } = input;
      const hasRecipients = Boolean(recipientIds?.length);
      const hasSegments = Boolean(segments?.length);
      if (hasRecipients === hasSegments || recipientIds?.some((id) => !id.trim()) || segments?.some((segment) => !segment.trim())) {
        invalidRequest(provider, "Provide either push subscription IDs or segments.");
      }
      if (!title.trim() || !body.trim()) invalidRequest(provider, "A push title and body are required.");
      const payload = JSON.stringify({
        app_id: appId,
        target_channel: "push",
        ...(hasRecipients ? { include_subscription_ids: recipientIds } : { included_segments: segments }),
        headings: { en: title },
        contents: { en: body },
        idempotency_key: randomUUID(),
      });
      return withProviderFallback(provider, input, () => request("https://api.onesignal.com/notifications", {
        method: "POST",
        headers: { Authorization: `Key ${apiKey}`, "Content-Type": "application/json" },
        body: payload,
      }, (data) => {
        const { id } = responseRecord(provider, data);
        if (typeof id !== "string" || !id) throw invalidResponse(provider);
        return { id };
      }), fallback);
    },
  };
}
