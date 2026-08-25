import { Queue } from "bullmq";
import { config } from "../config/config";
import { createRedisConnection } from "./connection";
import { ORDER_PROCESSING_QUEUE, type ProcessOrderJobData } from "./job.types";

export const orderProcessingQueue = new Queue<ProcessOrderJobData>(ORDER_PROCESSING_QUEUE, {
  connection: createRedisConnection(),
});

/// jobId = the client-supplied order_id: enqueuing the same order_id twice
/// is a no-op at the queue layer (BullMQ dedupes by jobId), which is a
/// second, belt-and-braces idempotency guard on top of the DB unique
/// constraint on Order.orderId.
export function enqueueOrderProcessing(clientOrderId: string, data: ProcessOrderJobData) {
  return orderProcessingQueue.add("process-order", data, {
    jobId: clientOrderId,
    attempts: config.bullmq.jobAttempts,
    backoff: { type: "exponential", delay: config.bullmq.backoffBaseDelayMs },
    removeOnComplete: { age: 3600 },
    removeOnFail: { age: 86400 },
  });
}
