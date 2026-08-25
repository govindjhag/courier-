import { ErrorCode } from "./error-codes";

export interface FieldError {
  field: string;
  message: string;
}

/// Base class for every error that error-handler.middleware.ts knows how to
/// render into the normalized error response shape. Anything that isn't an
/// AppError is treated as an unexpected 500.
export class AppError extends Error {
  readonly httpStatus: number;
  readonly code: ErrorCode;
  readonly details?: FieldError[];
  readonly supportedCouriers?: string[];

  constructor(
    httpStatus: number,
    code: ErrorCode,
    message: string,
    opts?: { details?: FieldError[]; supportedCouriers?: string[]; cause?: unknown },
  ) {
    super(message, { cause: opts?.cause });
    this.name = this.constructor.name;
    this.httpStatus = httpStatus;
    this.code = code;
    this.details = opts?.details;
    this.supportedCouriers = opts?.supportedCouriers;
  }
}

export class ValidationError extends AppError {
  constructor(details: FieldError[]) {
    super(400, ErrorCode.VALIDATION_ERROR, "Request failed validation", { details });
  }
}

export class UnknownCourierError extends AppError {
  constructor(courierPartner: string, supportedCouriers: string[]) {
    super(400, ErrorCode.UNKNOWN_COURIER, `Unknown courier_partner: "${courierPartner}"`, {
      supportedCouriers,
    });
  }
}

export class OrderNotFoundError extends AppError {
  constructor(orderId: string) {
    super(404, ErrorCode.ORDER_NOT_FOUND, `Order not found: "${orderId}"`);
  }
}

export class BatchNotFoundError extends AppError {
  constructor(batchId: string) {
    super(404, ErrorCode.BATCH_NOT_FOUND, `Batch not found: "${batchId}"`);
  }
}
