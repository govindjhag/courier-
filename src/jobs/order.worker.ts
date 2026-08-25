import { Worker, type Job } from "bullmq";
import { config } from "../config/config";
import { prisma } from "../db/prisma";
import { logger, logFailure } from "../common/logger/logger";
import { ordersService } from "../modules/orders/orders.service";
import { batchesRepository } from "../batches/batches.repository";
import { createRedisConnection } from "./connection";
import { ORDER_PROCESSING_QUEUE, type ProcessOrderJobData } from "./job.types";

async function handleJob(job: Job<ProcessOrderJobData>): Promise<void> {
  const { orderId, batchItemId, batchId } = job.data;

  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) {
    logger.warn({ order_id: orderId, batch_id: batchId }, "Order not found for queued job — skipping");
    return;
  }

  // Two-layer retry: attemptCreateShipment() inside processPendingOrder
  // already does its own fine-grained retry+backoff for transient courier
  // errors (see retry-with-backoff.ts). This job-level attempt count is the
  // coarser outer layer — BullMQ requeues the whole job with its own
  // backoff on failure. The BatchItem/Batch counters only move to a
  // terminal state on the LAST allowed job attempt, so the client polling
  // GET /orders/bulk/:id doesn't see a premature FAILED for an order that's
  // about to be retried.
  const attemptNumber = job.attemptsMade + 1;
  const maxAttempts = job.opts.attempts ?? 1;
  const isLastAttempt = attemptNumber >= maxAttempts;

  try {
    await ordersService.processPendingOrder(order);
    await batchesRepository.markItemSucceeded(batchItemId);
    await batchesRepository.incrementSuccessCount(batchId);
    await batchesRepository.completeBatchIfDone(batchId);
  } catch (err) {
    const errorCode = err instanceof Error ? err.constructor.name : "UnknownError";
    const errorMessage = err instanceof Error ? err.message : "Unknown failure";
    logFailure(
      `Bulk order processing failed (attempt ${attemptNumber}/${maxAttempts})`,
      { orderId: order.orderId, courierPartner: order.courierPartner, errorType: errorCode },
      err,
    );
    if (isLastAttempt) {
      await batchesRepository.markItemFailed(batchItemId, errorCode, errorMessage);
      await batchesRepository.incrementFailedCount(batchId);
      await batchesRepository.completeBatchIfDone(batchId);
    }
    // Re-throw regardless: BullMQ needs the rejection to drive its own
    // backoff/attempt bookkeeping, even on the last attempt (where it just
    // marks the job itself failed — orders.service already persisted the
    // durable FAILED order + tracking-history reconciliation record).
    throw err;
  }
}

export function startOrderWorker(): Worker<ProcessOrderJobData> {
  const worker = new Worker<ProcessOrderJobData>(ORDER_PROCESSING_QUEUE, handleJob, {
    connection: createRedisConnection(),
    concurrency: config.worker.concurrency,
  });

  worker.on("failed", (job, err) => {
    logger.error({ job_id: job?.id, err }, "Job failed after exhausting BullMQ attempts");
  });

  return worker;
}
