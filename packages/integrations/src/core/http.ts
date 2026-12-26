import { IntegrationError, normalizeIntegrationError } from "./errors";
import { executeExternalCall, type ExternalCallOptions } from "./resilience";

export interface HttpAdapterOptions extends ExternalCallOptions {
  allowLive?: boolean;
  fetch?: typeof globalThis.fetch;
}

export type ProviderFallback<Input, Result> = (input: Input, error: IntegrationError) => Result | Promise<Result>;

export function createJsonRequest(provider: string, options: HttpAdapterOptions) {
  const fetch = options.fetch ?? globalThis.fetch;
  if (!options.allowLive && fetch === globalThis.fetch) {
    throw new IntegrationError({
      provider, code: "LIVE_KEY_REJECTED", userMessage: "This integration is configured for test mode.", retryable: false,
    });
  }

  return <T>(url: string | URL, init: RequestInit, decode: (data: unknown) => T): Promise<T> =>
    executeExternalCall(provider, async (signal) => {
      let response: Response;
      try {
        response = await fetch(url, { ...init, signal, redirect: "error" });
      } catch {
        throw new IntegrationError({
          provider, code: "NETWORK", userMessage: "The service could not be reached.", retryable: true,
        });
      }
      if (!response.ok) throw normalizeIntegrationError(provider, { status: response.status });
      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        throw invalidResponse(provider);
      }
      return decode(payload);
    }, options);
}

export function invalidRequest(provider: string, userMessage: string): never {
  throw new IntegrationError({ provider, code: "INVALID_REQUEST", userMessage, retryable: false });
}

export function invalidResponse(provider: string): IntegrationError {
  return new IntegrationError({
    provider, code: "PROVIDER_ERROR", userMessage: "The service returned an unexpected response.", retryable: false,
  });
}

export function responseRecord(provider: string, data: unknown): Record<string, unknown> {
  if (!data || typeof data !== "object" || Array.isArray(data)) throw invalidResponse(provider);
  return data as Record<string, unknown>;
}

export async function withProviderFallback<Input, Result>(
  provider: string, input: Input, call: () => Promise<Result>, fallback?: ProviderFallback<Input, Result>,
  allowAmbiguousFallback = false,
): Promise<Result> {
  try {
    return await call();
  } catch (error) {
    if (!fallback || !(error instanceof IntegrationError)) throw error;
    const eligible = allowAmbiguousFallback
      ? error.retryable || error.code === "PROVIDER_ERROR"
      : error.code === "RATE_LIMITED" || (error.code === "PROVIDER_ERROR" && (error.statusCode ?? 0) >= 500);
    if (!eligible) throw error;
    try {
      return await fallback(input, error);
    } catch (fallbackError) {
      throw normalizeIntegrationError(provider, fallbackError);
    }
  }
}
