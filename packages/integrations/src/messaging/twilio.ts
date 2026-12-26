import { IntegrationError, normalizeIntegrationError } from "../core/errors";
import { createJsonRequest, invalidRequest, invalidResponse, responseRecord, withProviderFallback, type HttpAdapterOptions } from "../core/http";
import type { MmsInput, SmsAdapter, SmsFallback, SmsInput } from "./types";

const provider = "twilio";
const phonePattern = /^\+[1-9]\d{1,14}$/;

export interface TwilioSmsConfig extends HttpAdapterOptions {
  accountSid: string;
  authToken: string;
  from?: string;
  messagingServiceSid?: string;
  requireA2p10Dlc?: boolean;
  checkOptIn?: (to: string) => boolean | Promise<boolean>;
  verifyA2p10Dlc?: (input: SmsInput | MmsInput) => boolean | Promise<boolean>;
  fallback?: SmsFallback;
}

function isHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

async function checkPolicy(check: () => boolean | Promise<boolean>): Promise<boolean> {
  try {
    return await check() === true;
  } catch (error) {
    throw normalizeIntegrationError(provider, error);
  }
}

export function createTwilioSmsAdapter(config: TwilioSmsConfig): SmsAdapter {
  const request = createJsonRequest(provider, {
    ...config,
    retry: {
      ...config.retry,
      // A timed-out or disconnected send may already have been accepted by Twilio.
      shouldRetry: (error) => error.code === "RATE_LIMITED" && (config.retry?.shouldRetry?.(error) ?? true),
    },
  });
  const { accountSid, authToken, from, messagingServiceSid, checkOptIn, verifyA2p10Dlc, requireA2p10Dlc, fallback } = config;
  if (!/^AC[\da-f]{32}$/i.test(accountSid) || !authToken.trim()) {
    throw new IntegrationError({
      provider, code: "AUTH", userMessage: "Twilio account credentials are required.", retryable: false,
    });
  }
  if (from !== undefined && !phonePattern.test(from)) invalidRequest(provider, "The sender must be an E.164 phone number.");
  if (messagingServiceSid !== undefined && !/^MG[\da-f]{32}$/i.test(messagingServiceSid)) {
    invalidRequest(provider, "A valid Twilio Messaging Service SID is required.");
  }
  if (!from && !messagingServiceSid) invalidRequest(provider, "A Twilio sender or Messaging Service SID is required.");
  const url = `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`;
  const authorization = `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString("base64")}`;

  async function send(input: SmsInput | MmsInput, mms?: MmsInput) {
    if (!phonePattern.test(input.to)) invalidRequest(provider, "The recipient must be an E.164 phone number.");
    if (!input.body.trim()) invalidRequest(provider, "A message body is required.");
    if (mms && (!mms.mediaUrls?.length || !mms.mediaUrls.every(isHttpsUrl))) {
      invalidRequest(provider, "MMS requires valid HTTPS media URLs.");
    }
    if (input.optIn?.optedIn !== true || (checkOptIn && !(await checkPolicy(() => checkOptIn(input.to))))) {
      throw new IntegrationError({
        provider, code: "OPT_OUT", userMessage: "The recipient has not opted in to messages.", retryable: false,
      });
    }
    if ((requireA2p10Dlc && !messagingServiceSid && !input.a2p10Dlc?.campaignId?.trim()) ||
        (verifyA2p10Dlc && !(await checkPolicy(() => verifyA2p10Dlc(input))))) {
      throw new IntegrationError({
        provider, code: "COMPLIANCE_BLOCKED", userMessage: "The message does not meet A2P 10DLC requirements.", retryable: false,
      });
    }

    const body = new URLSearchParams({ To: input.to, Body: input.body });
    if (messagingServiceSid) body.set("MessagingServiceSid", messagingServiceSid);
    else if (from) body.set("From", from);
    for (const mediaUrl of mms?.mediaUrls ?? []) body.append("MediaUrl", mediaUrl);

    return withProviderFallback(provider, input, () => request(url, {
      method: "POST",
      headers: { Authorization: authorization, "Content-Type": "application/x-www-form-urlencoded" },
      body,
    }, (data) => {
      const { sid, status } = responseRecord(provider, data);
      if (typeof sid !== "string" || !sid || typeof status !== "string" || !status) throw invalidResponse(provider);
      return { id: sid, status };
    }), fallback);
  }

  return {
    sendSms: (input) => send(input),
    sendMms: (input) => send(input, input),
  };
}
