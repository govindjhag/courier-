import "../couriers"; // registers all courier adapters — required before any job runs
import { logger } from "../common/logger/logger";
import { startOrderWorker } from "./order.worker";

const worker = startOrderWorker();
logger.info("Order-processing worker started");

async function shutdown() {
  logger.info("Shutting down worker...");
  await worker.close();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
