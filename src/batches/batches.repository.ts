import type { BatchItemStatus, Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "../db/prisma";

type Tx = PrismaClient | Prisma.TransactionClient;

export const batchesRepository = {
  createBatch(totalCount: number, client: Tx = prisma) {
    return client.batch.create({ data: { totalCount, status: "PROCESSING" } });
  },

  createBatchItems(
    items: Array<{ batchId: string; orderId: string; courierPartner: string; status: BatchItemStatus }>,
    client: Tx = prisma,
  ) {
    return client.batchItem.createMany({ data: items });
  },

  findBatchItem(batchId: string, orderId: string, client: Tx = prisma) {
    return client.batchItem.findUnique({ where: { batchId_orderId: { batchId, orderId } } });
  },

  findById(batchId: string, client: Tx = prisma) {
    return client.batch.findUnique({ where: { id: batchId }, include: { items: true } });
  },

  markItemSucceeded(itemId: string, client: Tx = prisma) {
    return client.batchItem.update({ where: { id: itemId }, data: { status: "SUCCEEDED" } });
  },

  markItemFailed(itemId: string, errorCode: string, errorMessage: string, client: Tx = prisma) {
    return client.batchItem.update({
      where: { id: itemId },
      data: { status: "FAILED", errorCode, errorMessage },
    });
  },

  incrementSuccessCount(batchId: string, client: Tx = prisma) {
    return client.batch.update({ where: { id: batchId }, data: { successCount: { increment: 1 } } });
  },

  incrementFailedCount(batchId: string, client: Tx = prisma) {
    return client.batch.update({ where: { id: batchId }, data: { failedCount: { increment: 1 } } });
  },

  /// Atomic conditional update — avoids a read-then-write race across
  /// concurrent worker processes settling the last few items of a batch at
  /// the same time.
  async completeBatchIfDone(batchId: string, client: Tx = prisma): Promise<void> {
    await client.$executeRaw`
      UPDATE batches
      SET status = 'COMPLETED', updated_at = now()
      WHERE id = ${batchId}
        AND status <> 'COMPLETED'
        AND success_count + failed_count >= total_count
    `;
  },
};
