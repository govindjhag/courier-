import { ErrorCode } from "./error-codes";
import { FieldError } from "./app-error";

export interface ErrorResponseBody {
  success: false;
  error: {
    code: ErrorCode;
    message: string;
    details?: FieldError[];
    supported_couriers?: string[];
    request_id: string;
  };
}

export function buildErrorResponse(params: {
  code: ErrorCode;
  message: string;
  details?: FieldError[];
  supportedCouriers?: string[];
  requestId: string;
}): ErrorResponseBody {
  return {
    success: false,
    error: {
      code: params.code,
      message: params.message,
      ...(params.details ? { details: params.details } : {}),
      ...(params.supportedCouriers ? { supported_couriers: params.supportedCouriers } : {}),
      request_id: params.requestId,
    },
  };
}

export interface SuccessResponseBody<T> {
  success: true;
  data: T;
}

export function buildSuccessResponse<T>(data: T): SuccessResponseBody<T> {
  return { success: true, data };
}
