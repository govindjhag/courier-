import type { Request, Response } from "express";
import { ErrorCode } from "../errors/error-codes";
import { buildErrorResponse } from "../errors/error-response";

export function notFoundMiddleware(req: Request, res: Response): void {
  res.status(404).json(
    buildErrorResponse({
      code: ErrorCode.NOT_FOUND,
      message: `No route: ${req.method} ${req.path}`,
      requestId: req.requestId ?? "unknown",
    }),
  );
}
