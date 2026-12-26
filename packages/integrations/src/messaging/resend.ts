import { randomUUID } from "node:crypto";
import { IntegrationError } from "../core/errors";
import { createJsonRequest, invalidRequest, invalidResponse, responseRecord, withProviderFallback, type HttpAdapterOptions } from "../core/http";
import type { EmailAdapter, EmailFallback } from "./types";

const provider = "resend";
const emailPattern = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

export interface ResendEmailConfig extends HttpAdapterOptions {
  apiKey: string;
  from: string;
  fallback?: EmailFallback;
}

export function createResendEmailAdapter(config: ResendEmailConfig): EmailAdapter {
  const request = createJsonRequest(provider, config);
  const { apiKey, from, fallback } = config;
  if (!apiKey.trim()) {
    throw new IntegrationError({
      provider, code: "AUTH", userMessage: "A Resend API key is required.", retryable: false,
    });
  }
  if (!from.trim()) invalidRequest(provider, "An email sender is required.");

  return {
    async sendEmail(input) {
      const { subject, html, text } = input;
      const to = typeof input.to === "string" ? [input.to] : input.to;
      if (!to.length || !to.every((address) => emailPattern.test(address))) {
        invalidRequest(provider, "Valid recipient email addresses are required.");
      }
      if (!subject.trim() || (!html?.trim() && !text?.trim())) {
        invalidRequest(provider, "An email subject and HTML or plain-text body are required.");
      }
      const body = JSON.stringify({ from, to, subject, html, text });
      const idempotencyKey = randomUUID();
      return withProviderFallback(provider, input, () => request("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": idempotencyKey,
        },
        body,
      }, (data) => {
        const { id } = responseRecord(provider, data);
        if (typeof id !== "string" || !id) throw invalidResponse(provider);
        return { id };
      }), fallback);
    },
  };
}
