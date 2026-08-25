import type { NextFunction, Request, Response } from "express";
import type { ZodTypeAny } from "zod";
import { ValidationError } from "../errors/app-error";

/// Generic zod-validate middleware factory. On success, replaces req.body
/// with the parsed (and defaulted/coerced) value so downstream code can
/// trust its shape.
export function validateBody(schema: ZodTypeAny) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join(".") || "(root)",
        message: issue.message,
      }));
      throw new ValidationError(details);
    }
    req.body = result.data;
    next();
  };
}
