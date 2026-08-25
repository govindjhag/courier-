export const ORDER_PROCESSING_QUEUE = "order-processing";

export interface ProcessOrderJobData {
  orderId: string; // Order.id (uuid PK), not the client-supplied order_id
  batchItemId: string;
  batchId: string;
}
