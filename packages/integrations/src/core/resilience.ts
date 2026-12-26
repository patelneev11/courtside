import { IntegrationError, normalizeIntegrationError } from "./errors";

export interface RetryOptions {
  maxAttempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
  shouldRetry?: (error: IntegrationError) => boolean;
}

export async function withTimeout<T>(provider: string, timeoutMs: number, call: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const error = new IntegrationError({
        provider, code: "TIMEOUT", userMessage: "The service took too long to respond.", retryable: true,
      });
      reject(error);
      controller.abort(error);
    }, timeoutMs);
  });
  try {
    return await Promise.race([deadline, call(controller.signal)]);
  } finally {
    clearTimeout(timer);
  }
}

export async function withRetry<T>(call: () => Promise<T>, {
  maxAttempts = 3,
  baseDelayMs = 200,
  maxDelayMs = 2_000,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  random = Math.random,
  shouldRetry = () => true,
}: RetryOptions = {}): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await call();
    } catch (error) {
      if (!(error instanceof IntegrationError) || !error.retryable || attempt >= maxAttempts || !shouldRetry(error)) throw error;
      const ceiling = Math.min(maxDelayMs, baseDelayMs * 2 ** (attempt - 1));
      await sleep(Math.round(ceiling * (0.5 + random() / 2)));
    }
  }
}

export interface ExternalCallOptions {
  timeoutMs?: number;
  retry?: RetryOptions;
}

export async function executeExternalCall<T>(provider: string, call: (signal: AbortSignal) => Promise<T>, {
  timeoutMs = 10_000,
  retry,
}: ExternalCallOptions = {}): Promise<T> {
  return withRetry(async () => {
    try {
      return await withTimeout(provider, timeoutMs, call);
    } catch (error) {
      throw normalizeIntegrationError(provider, error);
    }
  }, retry);
}
