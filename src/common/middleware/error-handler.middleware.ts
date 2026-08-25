import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { AppError } from "../errors/app-error";
import { ErrorCode } from "../errors/error-codes";
import { buildErrorResponse } from "../errors/error-response";
import {
  CourierAuthError,
  CourierClientError,
  CourierServerError,
  CourierTimeoutError,
} from "../../couriers/errors";
import { logFailure } from "../logger/logger";

/// Single place that maps every error type the app can throw onto the one
/// normalized error response shape. This is the only middleware that knows
/// about that shape — nothing else in the app builds an error body by hand.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandlerMiddleware(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const requestId = req.requestId ?? "unknown";

  if (err instanceof AppError) {
    if (err.httpStatus >= 500) {
      logFailure(err.message, { requestId, errorType: err.constructor.name }, err);
    }
    res.status(err.httpStatus).json(
      buildErrorResponse({
        code: err.code,
        message: err.message,
        details: err.details,
        supportedCouriers: err.supportedCouriers,
        requestId,
      }),
    );
    return;
  }

  if (err instanceof ZodError) {
    const details = err.issues.map((issue) => ({
      field: issue.path.join(".") || "(root)",
      message: issue.message,
    }));
    res
      .status(400)
      .json(
        buildErrorResponse({ code: ErrorCode.VALIDATION_ERROR, message: "Request failed validation", details, requestId }),
      );
    return;
  }

  if (err instanceof CourierAuthError) {
    logFailure("Courier authentication failed", { requestId, courierPartner: err.courierPartner }, err);
    res
      .status(502)
      .json(
        buildErrorResponse({
          code: ErrorCode.COURIER_AUTH_FAILED,
          message: "Courier authentication failed",
          requestId,
        }),
      );
    return;
  }

  if (err instanceof CourierClientError) {
    logFailure("Courier rejected the request", { requestId, courierPartner: err.courierPartner }, err);
    res
      .status(502)
      .json(
        buildErrorResponse({
          code: ErrorCode.COURIER_REJECTED,
          message: "The courier rejected this request",
          requestId,
        }),
      );
    return;
  }

  if (err instanceof CourierServerError || err instanceof CourierTimeoutError) {
    logFailure("Courier unavailable", { requestId, courierPartner: (err as CourierServerError).courierPartner }, err);
    res
      .status(502)
      .json(
        buildErrorResponse({
          code: ErrorCode.COURIER_UNAVAILABLE,
          message: "The courier is currently unavailable — please retry later",
          requestId,
        }),
      );
    return;
  }

  logFailure("Unhandled internal error", { requestId, errorType: (err as Error)?.constructor?.name }, err);
  res
    .status(500)
    .json(buildErrorResponse({ code: ErrorCode.INTERNAL_ERROR, message: "Internal server error", requestId }));
}
