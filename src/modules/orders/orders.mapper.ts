import type { Order, TrackingHistory } from "@prisma/client";
import type { NormalizedOrderInput } from "../../couriers/types";
import type { OrderCoreInput } from "./dto/common.dto";

/// The unified request DTO (as accepted by our API) -> the adapter-facing
/// normalized input. This is the boundary between "our API contract" and
/// "what any courier adapter needs" — adapters never see OrderCoreInput.
export function toNormalizedOrderInput(dto: OrderCoreInput): NormalizedOrderInput {
  return {
    orderId: dto.order_id,
    pickupAddress: dto.pickup_address,
    deliveryAddress: dto.delivery_address,
    package: {
      weightKg: dto.package.weight_kg,
      dimensionsCm: dto.package.dimensions_cm
        ? {
            length: dto.package.dimensions_cm.length,
            width: dto.package.dimensions_cm.width,
            height: dto.package.dimensions_cm.height,
          }
        : undefined,
      description: dto.package.description,
    },
    paymentMode: dto.payment_mode,
    codAmount: dto.cod_amount,
    customer: dto.customer,
  };
}

export interface OrderResponseDto {
  order_id: string;
  courier_partner: string;
  courier_order_id: string | null;
  awb_number: string | null;
  status: string;
  failure_reason: string | null;
  created_at: string;
  updated_at: string;
}

export function toOrderResponseDto(order: Order): OrderResponseDto {
  return {
    order_id: order.orderId,
    courier_partner: order.courierPartner,
    courier_order_id: order.courierOrderId,
    awb_number: order.awbNumber,
    status: order.status,
    failure_reason: order.failureReason,
    created_at: order.createdAt.toISOString(),
    updated_at: order.updatedAt.toISOString(),
  };
}

export interface TrackResponseDto extends OrderResponseDto {
  tracking_history: Array<{ status: string; source: string; occurred_at: string }>;
}

export function toTrackResponseDto(order: Order, history: TrackingHistory[]): TrackResponseDto {
  return {
    ...toOrderResponseDto(order),
    tracking_history: history.map((event) => ({
      status: event.status,
      source: event.source,
      occurred_at: event.occurredAt.toISOString(),
    })),
  };
}
