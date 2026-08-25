import { afterAll, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../src/app";
import { prisma } from "../../src/db/prisma";
import { sampleOrder } from "./helpers";

const app = createApp();
const createdOrderIds: string[] = [];

describe("Idempotency on order_id (integration)", () => {
  afterAll(async () => {
    await prisma.trackingHistory.deleteMany({ where: { order: { orderId: { in: createdOrderIds } } } });
    await prisma.order.deleteMany({ where: { orderId: { in: createdOrderIds } } });
  });

  it("submitting the same order_id twice via POST /orders does not create a second shipment", async () => {
    const payload = sampleOrder();
    createdOrderIds.push(payload.order_id);

    const first = await request(app).post("/api/v1/orders").send(payload);
    expect(first.status).toBe(201);

    const second = await request(app).post("/api/v1/orders").send(payload);
    expect(second.status).toBe(200); // duplicate — same resource, not re-created
    expect(second.body.data.courier_order_id).toBe(first.body.data.courier_order_id);

    const rows = await prisma.order.findMany({ where: { orderId: payload.order_id } });
    expect(rows).toHaveLength(1);
  });
});
