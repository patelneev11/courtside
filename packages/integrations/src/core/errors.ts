export type IntegrationErrorCode =
  | "TIMEOUT"
  | "RATE_LIMITED"
  | "NETWORK"
  | "AUTH"
  | "INVALID_REQUEST"
  | "OPT_OUT"
  | "COMPLIANCE_BLOCKED"
  | "PROVIDER_ERROR"
  | "LIVE_KEY_REJECTED"
  | "WEBHOOK_SIGNATURE_INVALID";

interface IntegrationErrorOptions {
  provider: string;
  code: IntegrationErrorCode;
  userMessage: string;
  retryable: boolean;
  statusCode?: number;
  cause?: unknown;
}

export function redactSecrets(text: string): string {
  return text.replace(/\b(?:(?:sk|rk|whsec|re|os_v2_app)_[\w-]+|AIza[\w-]+|(?:AC|SK)[0-9a-fA-F]{32}\b)/g, "[REDACTED SECRET]");
}

export class IntegrationError extends Error {
  readonly provider: string;
  readonly code: IntegrationErrorCode;
  readonly userMessage: string;
  readonly retryable: boolean;
  readonly statusCode?: number;

  constructor({ provider, code, userMessage, retryable, statusCode, cause }: IntegrationErrorOptions) {
    super(redactSecrets(userMessage), {
      cause: cause instanceof Error ? new Error(redactSecrets(cause.message)) :
        typeof cause === "string" ? redactSecrets(cause) : undefined,
    });
    this.name = "IntegrationError";
    this.provider = provider;
    this.code = code;
    this.userMessage = this.message;
    this.retryable = retryable;
    this.statusCode = statusCode;
  }
}

export function normalizeIntegrationError(provider: string, error: unknown): IntegrationError {
  if (error instanceof IntegrationError) return error;

  const details = error && typeof error === "object" ? error : {};
  const statusCode = "statusCode" in details && typeof details.statusCode === "number" ? details.statusCode
    : "status" in details && typeof details.status === "number" ? details.status : undefined;
  const code = "code" in details ? details.code : undefined;
  const type = "type" in details ? details.type : undefined;
  const detail = "detail" in details ? details.detail : undefined;
  const transportCode = detail && typeof detail === "object" && "code" in detail ? detail.code : undefined;
  const normalized = (code: IntegrationErrorCode, userMessage: string, retryable: boolean) =>
    new IntegrationError({ provider, code, userMessage, retryable, statusCode });

  if (statusCode === 429 || type === "StripeRateLimitError") {
    return normalized("RATE_LIMITED", "The service is busy. Try again shortly.", true);
  }
  if (statusCode === 408 || code === "ETIMEDOUT" || transportCode === "ETIMEDOUT" ||
      ("name" in details && details.name === "TimeoutError")) {
    return normalized("TIMEOUT", "The service took too long to respond.", true);
  }
  if (type === "StripeConnectionError" || code === "ECONNRESET" || code === "ECONNREFUSED" || code === "EAI_AGAIN") {
    return normalized("NETWORK", "The service could not be reached.", true);
  }
  if (statusCode === 401 || statusCode === 403 || type === "StripeAuthenticationError" || type === "StripePermissionError") {
    return normalized("AUTH", "The service could not be authenticated.", false);
  }
  if (statusCode === 409 && code === "idempotency_key_in_use") {
    return normalized("PROVIDER_ERROR", "The service is still processing the request.", true);
  }
  if ((statusCode !== undefined && statusCode >= 400 && statusCode < 500) || type === "StripeInvalidRequestError") {
    return normalized("INVALID_REQUEST", "The service could not accept this request.", false);
  }
  return normalized("PROVIDER_ERROR", "The service could not complete the request.", type === "StripeAPIError" || (statusCode !== undefined && statusCode >= 500));
}
