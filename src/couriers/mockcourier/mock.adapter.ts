import { randomUUID } from "crypto";
import { config } from "../../config/config";
import { retryWithBackoff } from "../../common/retry/retry-with-backoff";
import { registerCourier } from "../courier.registry";
import { CourierServerError, isRetryableCourierError } from "../errors";
import type {
  ICourierAdapter,
  NormalizedCancelResult,
  NormalizedOrderInput,
  NormalizedShipmentResult,
  NormalizedTrackingResult,
} from "../types";

/// In-memory "remote" courier. Simulates latency and a configurable
/// failure rate so the retry/backoff machinery and the pluggable-adapter
/// architecture can be demonstrated and tested without any real network
/// dependency. A second, independent implementation of ICourierAdapter —
/// proof that adding a courier requires no changes outside its own folder.
class MockCourierClient {
  private shipments = new Map<string, { status: string; awb: string }>();

  async simulateCall<T>(makeResult: () => T): Promise<T> {
    await new Promise((resolve) => setTimeout(resolve, config.couriers.mock.latencyMs));
    if (Math.random() < config.couriers.mock.failureRate) {
      throw new CourierServerError("mock", "MockCourier simulated a transient 5xx failure");
    }
    return makeResult();
  }

  createShipment(orderId: string) {
    return this.simulateCall(() => {
      const courierOrderId = `MOCK-${orderId}-${randomUUID().slice(0, 8)}`;
      const awb = `AWB${Math.floor(Math.random() * 1e10)}`;
      this.shipments.set(courierOrderId, { status: "CREATED", awb });
      return { courierOrderId, awb };
    });
  }

  track(courierOrderId: string) {
    return this.simulateCall(() => {
      const shipment = this.shipments.get(courierOrderId);
      return shipment ?? { status: "CREATED", awb: "" };
    });
  }

  cancel(courierOrderId: string) {
    return this.simulateCall(() => {
      const shipment = this.shipments.get(courierOrderId);
      if (shipment) shipment.status = "CANCELLED";
      return { status: "CANCELLED" };
    });
  }
}

class MockCourierAdapter implements ICourierAdapter {
  readonly courierPartner = "mock";
  private client = new MockCourierClient();

  async authenticate(): Promise<void> {
    // MockCourier has no real auth handshake — no-op, present to satisfy the interface.
  }

  private withRetry<T>(fn: () => Promise<T>): Promise<T> {
    return retryWithBackoff(fn, {
      maxAttempts: config.couriers.mock.retry.maxAttempts,
      baseDelayMs: config.couriers.mock.retry.baseDelayMs,
      isRetryable: isRetryableCourierError,
    });
  }

  async createShipment(input: NormalizedOrderInput): Promise<NormalizedShipmentResult> {
    const rawRequest = { orderId: input.orderId, customer: input.customer };
    const result = await this.withRetry(() => this.client.createShipment(input.orderId));
    return {
      courierOrderId: result.courierOrderId,
      awbNumber: result.awb,
      status: "CREATED",
      rawRequest,
      rawResponse: result,
    };
  }

  async trackShipment(input: {
    courierOrderId: string;
  }): Promise<NormalizedTrackingResult> {
    const result = await this.withRetry(() => this.client.track(input.courierOrderId));
    const status = (result.status as NormalizedTrackingResult["status"]) ?? "CREATED";
    return {
      status,
      events: [{ status, occurredAt: new Date(), rawPayload: result }],
      rawResponse: result,
    };
  }

  async cancelShipment(input: { courierOrderId: string }): Promise<NormalizedCancelResult> {
    const rawRequest = { courierOrderId: input.courierOrderId };
    const result = await this.withRetry(() => this.client.cancel(input.courierOrderId));
    return {
      status: "CANCELLED",
      rawRequest,
      rawResponse: result,
    };
  }
}

registerCourier("mock", () => new MockCourierAdapter());

// Re-export for direct unit testing of the class shape.
export { MockCourierAdapter };
