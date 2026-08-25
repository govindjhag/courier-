import type { NextFunction, Request, RequestHandler, Response } from "express";

/// Express 4 doesn't forward rejected promises from async handlers to the
/// error middleware automatically — wrap every async controller with this so
/// a throw/rejection reaches error-handler.middleware.ts instead of hanging
/// the request.
export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>,
): RequestHandler {
  return (req, res, next) => {
    fn(req, res, next).catch(next);
  };
}
