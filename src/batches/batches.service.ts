import type { Prisma } from "@prisma/client";
import { prisma } from "../db/prisma";
import { ordersRepository } from "../modules/orders/orders.repository";
import { batchesRepository } from "./batches.repository";
import { enqueueOrderProcessing } from "../jobs/queue";
import { BatchNotFoundError } from "../common/errors/app-error";
import type { OrderCoreInput } from "../modules/orders/dto/common.dto";

function asJson(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

export const batchesService = {
  /// Persists the whole batch (Batch + BatchItem + new Order rows,
  /// PENDING) inside a single transaction, then enqueues one BullMQ job per
  /// genuinely-new item. Items whose order_id already exists are marked
  /// SUCCEEDED/skipped immediately and never enqueued — the idempotency
  /// contract for bulk submissions.
  async createBatch(orders: OrderCoreInput[]) {
    const orderIds = orders.map((o) => o.order_id);

    const { batchId, newItems } = await prisma.$transaction(async (tx) => {
      const existing = await ordersRepository.findManyByOrderIds(orderIds, tx);
      const existingIds = new Set(existing.map((o) => o.orderId));

      const batch = await batchesRepository.createBatch(orders.length, tx);

      await batchesRepository.createBatchItems(
        orders.map((o) => ({
          batchId: batch.id,
          orderId: o.order_id,
          courierPartner: o.courier_partner,
          status: existingIds.has(o.order_id) ? "SUCCEEDED" : "PENDING",
        })),
        tx,
      );

      const duplicateCount = existingIds.size;
      if (duplicateCount > 0) {
        await tx.batch.update({
          where: { id: batch.id },
          data: { successCount: { increment: duplicateCount } },
        });
      }

      const freshOrders = orders.filter((o) => !existingIds.has(o.order_id));
      const newItems: Array<{ orderId: string; internalOrderId: string; batchItemId: string }> = [];

      for (const order of freshOrders) {
        const item = await batchesRepository.findBatchItem(batch.id, order.order_id, tx);
        const created = await ordersRepository.create(
          {
            orderId: order.order_id,
            courierPartner: order.courier_partner,
            requestPayload: asJson(order),
            batchItemId: item!.id,
          },
          tx,
        );
        newItems.push({ orderId: order.order_id, internalOrderId: created.id, batchItemId: item!.id });
      }

      await batchesRepository.completeBatchIfDone(batch.id, tx);

      return { batchId: batch.id, newItems };
    });

    for (const item of newItems) {
      await enqueueOrderProcessing(item.orderId, {
        orderId: item.internalOrderId,
        batchItemId: item.batchItemId,
        batchId,
      });
    }

    return {
      batchId,
      totalCount: orders.length,
      acceptedCount: newItems.length,
      duplicateCount: orders.length - newItems.length,
    };
  },

  async getBatchStatus(batchId: string) {
    const batch = await batchesRepository.findById(batchId);
    if (!batch) throw new BatchNotFoundError(batchId);
    return batch;
  },
};
