import { describe, expect, it } from "vitest";
import { MockCourierAdapter } from "../../../src/couriers/mockcourier/mock.adapter";
import type { NormalizedOrderInput } from "../../../src/couriers/types";

const sampleInput: NormalizedOrderInput = {
  orderId: "test-order-1",
  pickupAddress: { line1: "1 Pickup St", city: "Mumbai", state: "MH", pincode: "400001", country: "IN" },
  deliveryAddress: { line1: "1 Drop St", city: "Delhi", state: "DL", pincode: "110001", country: "IN" },
  package: { weightKg: 1.2 },
  paymentMode: "PREPAID",
  customer: { name: "Jane Doe", phone: "9999999999" },
};

describe("MockCourierAdapter (ICourierAdapter contract)", () => {
  it("creates a shipment and returns a courierOrderId, awbNumber, and CREATED status", async () => {
    const adapter = new MockCourierAdapter();
    const result = await adapter.createShipment(sampleInput);

    expect(result.courierOrderId).toContain(sampleInput.orderId);
    expect(result.awbNumber).toBeTruthy();
    expect(result.status).toBe("CREATED");
    expect(result.rawRequest).toBeDefined();
    expect(result.rawResponse).toBeDefined();
  });

  it("tracks a shipment after creation", async () => {
    const adapter = new MockCourierAdapter();
    const created = await adapter.createShipment(sampleInput);

    const tracked = await adapter.trackShipment({ courierOrderId: created.courierOrderId });

    expect(tracked.status).toBe("CREATED");
    expect(tracked.events).toHaveLength(1);
  });

  it("cancels a shipment after creation", async () => {
    const adapter = new MockCourierAdapter();
    const created = await adapter.createShipment(sampleInput);

    const cancelled = await adapter.cancelShipment({ courierOrderId: created.courierOrderId });

    expect(cancelled.status).toBe("CANCELLED");

    const tracked = await adapter.trackShipment({ courierOrderId: created.courierOrderId });
    expect(tracked.status).toBe("CANCELLED");
  });

  it("authenticate() is a no-op that resolves without throwing", async () => {
    const adapter = new MockCourierAdapter();
    await expect(adapter.authenticate()).resolves.toBeUndefined();
  });
});
