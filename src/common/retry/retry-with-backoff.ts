export interface RetryOptions {
  maxAttempts: number;
  baseDelayMs: number;
  maxDelayMs?: number;
  isRetryable: (err: unknown) => boolean;
  onRetry?: (attempt: number, err: unknown, delayMs: number) => void;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/// Exponential backoff with jitter. Attempt 1 is the first (non-retry) call.
/// Only errors for which isRetryable() returns true trigger another attempt —
/// e.g. courier 5xx/timeout, never courier 4xx.
export async function retryWithBackoff<T>(fn: () => Promise<T>, opts: RetryOptions): Promise<T> {
  const maxDelayMs = opts.maxDelayMs ?? 10_000;
  let lastError: unknown;

  for (let attempt = 1; attempt <= opts.maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const isLastAttempt = attempt === opts.maxAttempts;
      if (isLastAttempt || !opts.isRetryable(err)) {
        throw err;
      }
      const exponential = opts.baseDelayMs * 2 ** (attempt - 1);
      const jitter = Math.random() * opts.baseDelayMs;
      const delayMs = Math.min(exponential + jitter, maxDelayMs);
      opts.onRetry?.(attempt, err, delayMs);
      await sleep(delayMs);
    }
  }

  throw lastError;
}
