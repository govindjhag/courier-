import "./couriers"; // registers all courier adapters — required before any request is handled
import express, { type Application } from "express";
import pinoHttp from "pino-http";
import swaggerUi from "swagger-ui-express";
import { logger } from "./common/logger/logger";
import { requestIdMiddleware } from "./common/middleware/request-id.middleware";
import { notFoundMiddleware } from "./common/middleware/not-found.middleware";
import { errorHandlerMiddleware } from "./common/middleware/error-handler.middleware";
import { ordersRouter } from "./modules/orders/orders.routes";
import { batchesRouter } from "./batches/batches.routes";
import { listSupportedCouriers } from "./couriers";
import { generateOpenApiDocument } from "./docs/openapi-registry";

export function createApp(): Application {
  const app = express();

  app.use(express.json());
  app.use(requestIdMiddleware);
  app.use(pinoHttp({ logger, genReqId: (req) => (req as { requestId: string }).requestId }));

  app.get("/health", (_req, res) => {
    res.json({ status: "ok", supported_couriers: listSupportedCouriers() });
  });

  const openApiDocument = generateOpenApiDocument();
  app.get("/docs.json", (_req, res) => res.json(openApiDocument));
  app.use("/docs", swaggerUi.serve, swaggerUi.setup(openApiDocument));

  app.use("/api/v1/orders/bulk", batchesRouter);
  app.use("/api/v1/orders", ordersRouter);

  app.use(notFoundMiddleware);
  app.use(errorHandlerMiddleware);

  return app;
}
