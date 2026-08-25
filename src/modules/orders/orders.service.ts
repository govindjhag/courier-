import type { Order, Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma";
import { resolveCourier } from "../../couriers";
import { OrderNotFoundError } from "../../common/errors/app-error";
import { logger } from "../../common/logger/logger";
import { ordersRepository } from "./orders.repository";
import { toNormalizedOrderInput } from "./orders.mapper";
import type { OrderCoreInput } from "./dto/common.dto";

function asJson(value: unknown): Prisma.InputJsonValue {
  return (value === undefined ? null : JSON.parse(JSON.stringify(value))) as Prisma.InputJsonValue;
}

/// Attempts the courier createShipment call for an already-persisted PENDING
/// order and records the outcome (success or failure) as both an Order
/// update and a TrackingHistory row. Shared by the synchronous single-order
/// flow and the async bulk worker so the audit trail is identical either way.
async function attemptCreateShipment(order: Order, input: OrderCoreInput): Promise<Order> {
  const adapter = resolveCourier(order.courierPartner);
  const normalizedInput = toNormalizedOrderInput(input);

  try {
    const result = await adapter.createShipment(normalizedInput);
    const updated = await prisma.$transaction(async (tx) => {
      const updatedOrder = await ordersRepository.markSucceeded(
        order.id,
        {
          courierOrderId: result.courierOrderId,
          awbNumber: result.awbNumber,
          status: result.status,
          courierRequestPayload: asJson(result.rawRequest),
          courierResponsePayload: asJson(result.rawResponse),
        },
        tx,
      );
      await ordersRepository.addTrackingEvent(
        {
          orderId: order.id,
          status: result.status,
          rawPayload: asJson(result.rawResponse),
          source: "create",
        },
        tx,
      );
      return updatedOrder;
    });
    return updated;
  } catch (err) {
    const failureReason = err instanceof Error ? err.message : "Unknown courier failure";
    logger.error(
      { order_id: order.orderId, courier_partner: order.courierPartner, error_type: (err as Error)?.constructor?.name },
      "Failed to create shipment with courier",
    );
    const updated = await prisma.$transaction(async (tx) => {
      const updatedOrder = await ordersRepository.markFailed(order.id, { failureReason }, tx);
      await ordersRepository.addTrackingEvent(
        {
          orderId: order.id,
          status: "FAILED",
          rawPayload: asJson({ error: failureReason }),
          source: "create",
        },
        tx,
      );
      return updatedOrder;
    });
    // Re-throw so callers (sync controller, bulk worker) can react to the
    // failure — the audit trail above is already durably persisted either way.
    void updated;
    throw err;
  }
}

export const ordersService = {
  /// Synchronous single-order create. Idempotent: a repeat call with the
  /// same order_id returns the existing order untouched rather than
  /// creating a second shipment.
  async createOrder(dto: OrderCoreInput): Promise<{ order: Order; isDuplicate: boolean }> {
    // Validate the courier exists before persisting anything.
    resolveCourier(dto.courier_partner);

    const existing = await ordersRepository.findByOrderId(dto.order_id);
    if (existing) {
      return { order: existing, isDuplicate: true };
    }

    const order = await ordersRepository.create({
      orderId: dto.order_id,
      courierPartner: dto.courier_partner,
      requestPayload: asJson(dto),
    });

    const updated = await attemptCreateShipment(order, dto);
    return { order: updated, isDuplicate: false };
  },

  async trackOrder(orderId: string) {
    const order = await ordersRepository.findByOrderId(orderId);
    if (!order) throw new OrderNotFoundError(orderId);

    if (order.courierOrderId && order.status !== "CANCELLED" && order.status !== "FAILED") {
      const adapter = resolveCourier(order.courierPartner);
      const result = await adapter.trackShipment({
        courierOrderId: order.courierOrderId,
        awbNumber: order.awbNumber,
      });
      await prisma.$transaction(async (tx) => {
        await ordersRepository.updateStatus(order.id, result.status, tx);
        for (const event of result.events) {
          await ordersRepository.addTrackingEvent(
            { orderId: order.id, status: event.status, rawPayload: asJson(event.rawPayload), source: "track_poll" },
            tx,
          );
        }
      });
    }

    const refreshed = await ordersRepository.findByOrderId(orderId);
    const history = await ordersRepository.getTrackingHistory(refreshed!.id);
    return { order: refreshed!, history };
  },

  async cancelOrder(orderId: string) {
    const order = await ordersRepository.findByOrderId(orderId);
    if (!order) throw new OrderNotFoundError(orderId);

    if (!order.courierOrderId) {
      const updated = await prisma.$transaction(async (tx) => {
        const o = await ordersRepository.updateStatus(order.id, "CANCELLED", tx);
        await ordersRepository.addTrackingEvent(
          { orderId: order.id, status: "CANCELLED", rawPayload: asJson({ reason: "cancelled before courier confirmation" }), source: "cancel" },
          tx,
        );
        return o;
      });
      return updated;
    }

    const adapter = resolveCourier(order.courierPartner);
    const result = await adapter.cancelShipment({
      courierOrderId: order.courierOrderId,
      awbNumber: order.awbNumber,
    });

    const updated = await prisma.$transaction(async (tx) => {
      const o = await ordersRepository.updateStatus(order.id, result.status, tx);
      await ordersRepository.addTrackingEvent(
        { orderId: order.id, status: result.status, rawPayload: asJson(result.rawResponse), source: "cancel" },
        tx,
      );
      return o;
    });
    return updated;
  },

  /// Called by the bulk worker for a PENDING order created via the batch
  /// flow. Reuses the same attemptCreateShipment path as the synchronous
  /// endpoint so behavior/audit-trail is identical.
  async processPendingOrder(order: Order): Promise<Order> {
    const dto = order.requestPayload as unknown as OrderCoreInput;
    return attemptCreateShipment(order, dto);
  },
};
