import type { Order, Prisma, PrismaClient, ShipmentStatus } from "@prisma/client";
import { prisma } from "../../db/prisma";

type Tx = PrismaClient | Prisma.TransactionClient;

export const ordersRepository = {
  findByOrderId(orderId: string, client: Tx = prisma): Promise<Order | null> {
    return client.order.findUnique({ where: { orderId } });
  },

  findManyByOrderIds(orderIds: string[], client: Tx = prisma): Promise<Order[]> {
    return client.order.findMany({ where: { orderId: { in: orderIds } } });
  },

  create(
    data: {
      orderId: string;
      courierPartner: string;
      requestPayload: Prisma.InputJsonValue;
      batchItemId?: string;
    },
    client: Tx = prisma,
  ): Promise<Order> {
    return client.order.create({
      data: {
        orderId: data.orderId,
        courierPartner: data.courierPartner,
        requestPayload: data.requestPayload,
        status: "PENDING",
        ...(data.batchItemId ? { batchItemId: data.batchItemId } : {}),
      },
    });
  },

  markSucceeded(
    id: string,
    data: {
      courierOrderId: string;
      awbNumber: string | null;
      status: ShipmentStatus;
      courierRequestPayload: Prisma.InputJsonValue;
      courierResponsePayload: Prisma.InputJsonValue;
    },
    client: Tx = prisma,
  ): Promise<Order> {
    return client.order.update({
      where: { id },
      data: {
        courierOrderId: data.courierOrderId,
        awbNumber: data.awbNumber,
        status: data.status,
        courierRequestPayload: data.courierRequestPayload,
        courierResponsePayload: data.courierResponsePayload,
        failureReason: null,
      },
    });
  },

  markFailed(
    id: string,
    data: { failureReason: string; courierRequestPayload?: Prisma.InputJsonValue },
    client: Tx = prisma,
  ): Promise<Order> {
    return client.order.update({
      where: { id },
      data: {
        status: "FAILED",
        failureReason: data.failureReason,
        ...(data.courierRequestPayload !== undefined
          ? { courierRequestPayload: data.courierRequestPayload }
          : {}),
      },
    });
  },

  updateStatus(id: string, status: ShipmentStatus, client: Tx = prisma): Promise<Order> {
    return client.order.update({ where: { id }, data: { status } });
  },

  addTrackingEvent(
    data: { orderId: string; status: ShipmentStatus; rawPayload: Prisma.InputJsonValue; source: string },
    client: Tx = prisma,
  ) {
    return client.trackingHistory.create({
      data: {
        orderId: data.orderId,
        status: data.status,
        rawPayload: data.rawPayload,
        source: data.source,
      },
    });
  },

  getTrackingHistory(orderId: string, client: Tx = prisma) {
    return client.trackingHistory.findMany({
      where: { orderId },
      orderBy: { occurredAt: "asc" },
    });
  },
};
