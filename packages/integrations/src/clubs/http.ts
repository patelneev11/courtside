import { IntegrationError, normalizeIntegrationError } from "../core/errors";
import { executeExternalCall, type ExternalCallOptions } from "../core/resilience";
import type { ClubApiProvider } from "./types";
import { invalidClubRequest, parseHttpsUrl } from "./validation";

export interface ClubApiOptions {
  apiKey: string;
  baseUrl?: string;
  environment?: "sandbox" | "live";
  allowLiveApi?: boolean;
  fetchImpl?: typeof fetch;
  externalCallOptions?: ExternalCallOptions;
}

type ClubHttpRequest =
  | { method: "GET"; query: Record<string, string> }
  | { method: "POST"; body: Record<string, string>; idempotencyKey?: string; emptyResponse?: boolean };

export function invalidClubResponse(provider: ClubApiProvider): IntegrationError {
  return new IntegrationError({
    provider, code: "PROVIDER_ERROR", userMessage: "The service returned an invalid response.", retryable: false,
  });
}

export function createClubHttp(provider: ClubApiProvider, sandboxBaseUrl: string, {
  apiKey, baseUrl, environment = "sandbox", allowLiveApi = false, fetchImpl = fetch, externalCallOptions,
}: ClubApiOptions) {
  function rejectLiveApi(): never {
    throw new IntegrationError({
      provider, code: "LIVE_KEY_REJECTED", userMessage: "This club integration is configured for test mode.", retryable: false,
    });
  }

  if (environment !== "sandbox" && environment !== "live") {
    throw invalidClubRequest(provider, "An invalid club API environment was configured.");
  }
  if (environment === "live" && !allowLiveApi) rejectLiveApi();
  const key = apiKey?.trim();
  if (!key || !/^[\x21-\x7e]+$/.test(key)) {
    throw new IntegrationError({
      provider, code: "AUTH", userMessage: "A valid club API key is required.", retryable: false,
    });
  }
  if (environment === "live" && !baseUrl) {
    throw invalidClubRequest(provider, "A live club API base URL must be configured explicitly.");
  }
  const base = parseHttpsUrl(provider, baseUrl ?? sandboxBaseUrl);
  if (environment === "sandbox" && baseUrl !== undefined && !allowLiveApi && base.origin !== new URL(sandboxBaseUrl).origin) {
    rejectLiveApi();
  }
  if (base.search || base.hash) {
    throw invalidClubRequest(provider, "The club API base URL cannot contain a query or fragment.");
  }
  if (!base.pathname.endsWith("/")) base.pathname += "/";

  return {
    mode: environment,
    request(path: string, input: ClubHttpRequest): Promise<unknown> {
      const url = new URL(path, base);
      const headers: Record<string, string> = { Accept: "application/json", Authorization: `Bearer ${key}` };
      if (input.method === "GET") {
        url.search = new URLSearchParams(input.query).toString();
      } else {
        headers["Content-Type"] = "application/json";
        if (input.idempotencyKey !== undefined) {
          if (!/^[\x21-\x7e]+$/.test(input.idempotencyKey)) {
            throw invalidClubRequest(provider, "The idempotency key is invalid.");
          }
          headers["Idempotency-Key"] = input.idempotencyKey;
        }
      }
      const options = input.method === "POST" && (!input.idempotencyKey || environment === "live")
        ? { ...externalCallOptions, retry: { ...externalCallOptions?.retry, maxAttempts: 1 } }
        : externalCallOptions;
      return executeExternalCall(provider, async (signal) => {
        let response: Response;
        try {
          response = await fetchImpl(url, {
            method: input.method, headers, signal, redirect: "error",
            body: input.method === "POST" ? JSON.stringify(input.body) : undefined,
          });
        } catch {
          throw normalizeIntegrationError(provider, { code: "ECONNRESET" });
        }
        if (!response.ok || (input.method === "POST" && input.emptyResponse)) {
          await response.body?.cancel().catch(() => {});
          if (!response.ok) throw normalizeIntegrationError(provider, { statusCode: response.status });
          return;
        }
        try {
          return await response.json();
        } catch {
          throw invalidClubResponse(provider);
        }
      }, options);
    },
  };
}
