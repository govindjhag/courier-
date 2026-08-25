import { randomUUID } from "crypto";
import type { OrderCoreInput } from "../../src/modules/orders/dto/common.dto";

export function uniqueOrderId(prefix: string): string {
  return `${prefix}-${randomUUID()}`;
}

export function sampleOrder(overrides: Partial<OrderCoreInput> = {}): OrderCoreInput {
  return {
    order_id: uniqueOrderId("itest"),
    courier_partner: "mock",
    pickup_address: { line1: "1 Pickup St", city: "Mumbai", state: "MH", pincode: "400001", country: "IN" },
    delivery_address: { line1: "1 Drop St", city: "Delhi", state: "DL", pincode: "110001", country: "IN" },
    package: { weight_kg: 1.2 },
    payment_mode: "PREPAID",
    customer: { name: "Jane Doe", phone: "9999999999" },
    ...overrides,
  };
}
