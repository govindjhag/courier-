import type { Batch, BatchItem } from "@prisma/client";

export function toBatchStatusDto(batch: Batch & { items: BatchItem[] }) {
  return {
    batch_id: batch.id,
    status: batch.status,
    total_count: batch.totalCount,
    success_count: batch.successCount,
    failed_count: batch.failedCount,
    items: batch.items.map((item) => ({
      order_id: item.orderId,
      courier_partner: item.courierPartner,
      status: item.status,
      error_code: item.errorCode,
      error_message: item.errorMessage,
    })),
  };
}
