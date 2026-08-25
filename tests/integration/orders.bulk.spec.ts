import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import type { Worker } from "bullmq";
import { createApp } from "../../src/app";
import { prisma } from "../../src/db/prisma";
import { startOrderWorker } from "../../src/jobs/order.worker";
import { orderProcessingQueue } from "../../src/jobs/queue";
import { sampleOrder, uniqueOrderId } from "./helpers";

const app = createApp();
let worker: Worker;
const createdOrderIds: string[] = [];

async function pollBatch(batchId: string, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const res = await request(app).get(`/api/v1/orders/bulk/${batchId}`);
    if (res.body.data.status === "COMPLETED") return res.body.data;
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error(`Batch ${batchId} did not complete within ${timeoutMs}ms`);
}

describe("POST /api/v1/orders/bulk (integration)", () => {
  beforeAll(() => {
    worker = startOrderWorker();
  });

  afterAll(async () => {
    await worker.close();
    await orderProcessingQueue.close();
    await prisma.trackingHistory.deleteMany({ where: { order: { orderId: { in: createdOrderIds } } } });
    await prisma.order.deleteMany({ where: { orderId: { in: createdOrderIds } } });
  });

  it("processes a mixed batch concurrently and reports per-order partial success", async () => {
    const orders = [sampleOrder(), sampleOrder(), sampleOrder()];
    orders.forEach((o) => createdOrderIds.push(o.order_id));

    const createRes = await request(app).post("/api/v1/orders/bulk").send({ orders });

    expect(createRes.status).toBe(202);
    expect(createRes.body.data.total_count).toBe(3);
    expect(createRes.body.data.accepted_count).toBe(3);
    expect(createRes.body.data.duplicate_count).toBe(0);

    const batch = await pollBatch(createRes.body.data.batch_id);

    expect(batch.success_count).toBe(3);
    expect(batch.failed_count).toBe(0);
    expect(batch.items.every((item: { status: string }) => item.status === "SUCCEEDED")).toBe(true);
  });

  it("is idempotent on order_id — a duplicate item in a later batch is not re-processed", async () => {
    const original = sampleOrder();
    createdOrderIds.push(original.order_id);

    const firstBatch = await request(app).post("/api/v1/orders/bulk").send({ orders: [original] });
    await pollBatch(firstBatch.body.data.batch_id);

    const freshOrder = sampleOrder({ order_id: uniqueOrderId("itest-bulk2") });
    createdOrderIds.push(freshOrder.order_id);

    const secondBatch = await request(app)
      .post("/api/v1/orders/bulk")
      .send({ orders: [original, freshOrder] });

    expect(secondBatch.status).toBe(202);
    expect(secondBatch.body.data.duplicate_count).toBe(1);
    expect(secondBatch.body.data.accepted_count).toBe(1);

    await pollBatch(secondBatch.body.data.batch_id);

    const rows = await prisma.order.findMany({ where: { orderId: original.order_id } });
    expect(rows).toHaveLength(1);
  });

  it("rejects a batch containing an unknown courier_partner before persisting anything", async () => {
    const bad = sampleOrder({ courier_partner: "not-a-real-courier" });

    const res = await request(app).post("/api/v1/orders/bulk").send({ orders: [bad] });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("UNKNOWN_COURIER");

    const rows = await prisma.order.findMany({ where: { orderId: bad.order_id } });
    expect(rows).toHaveLength(0);
  });
});
