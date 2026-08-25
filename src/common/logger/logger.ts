import pino from "pino";
import { config } from "../../config/config";

export const logger = pino({
  level: config.logLevel,
  transport:
    config.env === "development"
      ? { target: "pino-pretty", options: { colorize: true, translateTime: "HH:MM:ss" } }
      : undefined,
  serializers: {
    err: pino.stdSerializers.err,
  },
});

export interface FailureLogContext {
  orderId?: string;
  courierPartner?: string;
  requestId?: string;
  errorType?: string;
  [key: string]: unknown;
}

export function logFailure(message: string, ctx: FailureLogContext, err?: unknown) {
  logger.error(
    {
      order_id: ctx.orderId,
      courier_partner: ctx.courierPartner,
      request_id: ctx.requestId,
      error_type: ctx.errorType ?? (err instanceof Error ? err.constructor.name : "UnknownError"),
      err,
    },
    message,
  );
}
