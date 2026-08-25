import { describe, expect, it, vi } from "vitest";
import { retryWithBackoff } from "../../../src/common/retry/retry-with-backoff";

class RetryableError extends Error {}
class NonRetryableError extends Error {}

describe("retryWithBackoff", () => {
  it("returns the result on first success without retrying", async () => {
    const fn = vi.fn().mockResolvedValue("ok");

    const result = await retryWithBackoff(fn, {
      maxAttempts: 3,
      baseDelayMs: 10,
      isRetryable: () => true,
    });

    expect(result).toBe("ok");
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("retries retryable errors up to maxAttempts, then succeeds", async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(new RetryableError("fail 1"))
      .mockRejectedValueOnce(new RetryableError("fail 2"))
      .mockResolvedValueOnce("ok");

    const result = await retryWithBackoff(fn, {
      maxAttempts: 3,
      baseDelayMs: 1,
      isRetryable: (err) => err instanceof RetryableError,
    });

    expect(result).toBe("ok");
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it("throws immediately on a non-retryable error without retrying", async () => {
    const fn = vi.fn().mockRejectedValue(new NonRetryableError("bad request"));

    await expect(
      retryWithBackoff(fn, {
        maxAttempts: 3,
        baseDelayMs: 1,
        isRetryable: (err) => err instanceof RetryableError,
      }),
    ).rejects.toThrow(NonRetryableError);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("throws the last error once maxAttempts is exhausted", async () => {
    const fn = vi.fn().mockRejectedValue(new RetryableError("always fails"));

    await expect(
      retryWithBackoff(fn, {
        maxAttempts: 3,
        baseDelayMs: 1,
        isRetryable: () => true,
      }),
    ).rejects.toThrow("always fails");
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it("calls onRetry with increasing attempt numbers", async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(new RetryableError("fail"))
      .mockResolvedValueOnce("ok");
    const onRetry = vi.fn();

    await retryWithBackoff(fn, {
      maxAttempts: 3,
      baseDelayMs: 1,
      isRetryable: () => true,
      onRetry,
    });

    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onRetry.mock.calls[0][0]).toBe(1);
  });
});
