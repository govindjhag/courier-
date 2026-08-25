/// The fixed vocabulary every adapter must translate its courier's failures
/// into. orders.service.ts / batches worker only ever branch on these four
/// types, never on a courier-specific error shape.

export class CourierAuthError extends Error {
  constructor(
    public readonly courierPartner: string,
    message: string,
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = "CourierAuthError";
  }
}

/// Courier rejected the request (4xx, not auth). Not retryable — the request
/// itself is bad.
export class CourierClientError extends Error {
  constructor(
    public readonly courierPartner: string,
    message: string,
    public readonly rawMessage?: string,
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = "CourierClientError";
  }
}

/// Courier had a server-side failure (5xx). Retryable.
export class CourierServerError extends Error {
  constructor(
    public readonly courierPartner: string,
    message: string,
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = "CourierServerError";
  }
}

/// Network-level timeout / connection failure talking to the courier. Retryable.
export class CourierTimeoutError extends Error {
  constructor(
    public readonly courierPartner: string,
    message: string,
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = "CourierTimeoutError";
  }
}

export type CourierError =
  | CourierAuthError
  | CourierClientError
  | CourierServerError
  | CourierTimeoutError;

export function isRetryableCourierError(err: unknown): boolean {
  return err instanceof CourierServerError || err instanceof CourierTimeoutError;
}
