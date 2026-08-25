import { afterAll, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../src/app";
import { prisma } from "../../src/db/prisma";
import { sampleOrder } from "./helpers";

const app = createApp();
const createdOrderIds: string[] = [];

describe("POST /api/v1/orders (integration)", () => {
  afterAll(async () => {
    await prisma.trackingHistory.deleteMany({ where: { order: { orderId: { in: createdOrderIds } } } });
    await prisma.order.deleteMany({ where: { orderId: { in: createdOrderIds } } });
  });

  it("creates an order against the mock courier and persists it with tracking history", async () => {
    const payload = sampleOrder();
    createdOrderIds.push(payload.order_id);

    const res = await request(app).post("/api/v1/orders").send(payload);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.order_id).toBe(payload.order_id);
    expect(res.body.data.courier_partner).toBe("mock");
    expect(res.body.data.status).toBe("CREATED");
    expect(res.body.data.courier_order_id).toBeTruthy();
    expect(res.body.data.awb_number).toBeTruthy();

    const dbOrder = await prisma.order.findUnique({ where: { orderId: payload.order_id } });
    expect(dbOrder).not.toBeNull();
    expect(dbOrder!.courierRequestPayload).not.toBeNull();
    expect(dbOrder!.courierResponsePayload).not.toBeNull();

    const history = await prisma.trackingHistory.findMany({ where: { orderId: dbOrder!.id } });
    expect(history).toHaveLength(1);
    expect(history[0].source).toBe("create");
  });

  it("rejects an unknown courier_partner with 400 and the supported list", async () => {
    const payload = sampleOrder({ order_id: "unused-because-validation-fails-first", courier_partner: "not-a-real-courier" });

    const res = await request(app).post("/api/v1/orders").send(payload);

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("UNKNOWN_COURIER");
    expect(res.body.error.supported_couriers).toEqual(expect.arrayContaining(["mock", "urbanebolt"]));
  });

  it("rejects invalid payloads with 400 and field-level details", async () => {
    const res = await request(app).post("/api/v1/orders").send({ order_id: "missing-fields" });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(res.body.error.details.length).toBeGreaterThan(0);
  });

  it("returns 404 for tracking a non-existent order", async () => {
    const res = await request(app).get("/api/v1/orders/does-not-exist/track");
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("ORDER_NOT_FOUND");
  });
});
