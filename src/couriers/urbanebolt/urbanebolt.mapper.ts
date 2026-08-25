import type { ShipmentStatus } from "@prisma/client";
import type { NormalizedOrderInput } from "../types";
import type {
  UrbaneBoltAddress,
  UrbaneBoltCreateShipmentRequest,
  UrbaneBoltNativeStatus,
} from "./urbanebolt.types";
import type { Address } from "../types";

/// The only place in the codebase that knows UrbaneBolt's wire format.
/// TODO: confirm every field name below against the real UrbaneBolt UAT
/// Postman docs — this is a placeholder mapping (see urbanebolt.types.ts).

function toUrbaneBoltAddress(address: Address): UrbaneBoltAddress {
  return {
    address_line1: address.line1,
    address_line2: address.line2,
    city: address.city,
    state: address.state,
    pincode: address.pincode,
    country: address.country,
  };
}

export function toUrbaneBoltCreateRequest(
  input: NormalizedOrderInput,
): UrbaneBoltCreateShipmentRequest {
  return {
    reference_id: input.orderId,
    pickup: toUrbaneBoltAddress(input.pickupAddress),
    drop: toUrbaneBoltAddress(input.deliveryAddress),
    package: {
      weight: input.package.weightKg,
      length_cm: input.package.dimensionsCm?.length,
      width_cm: input.package.dimensionsCm?.width,
      height_cm: input.package.dimensionsCm?.height,
      description: input.package.description,
    },
    payment_mode: input.paymentMode,
    cod_amount: input.codAmount,
    consignee: {
      name: input.customer.name,
      phone: input.customer.phone,
      email: input.customer.email,
    },
  };
}

const STATUS_MAP: Record<UrbaneBoltNativeStatus, ShipmentStatus> = {
  ORDER_CREATED: "CREATED",
  PICKUP_SCHEDULED: "CREATED",
  PICKED_UP: "PICKED_UP",
  IN_TRANSIT: "IN_TRANSIT",
  OUT_FOR_DELIVERY: "IN_TRANSIT",
  DELIVERED: "DELIVERED",
  CANCELLED: "CANCELLED",
  FAILED: "FAILED",
};

export function mapUrbaneBoltStatus(nativeStatus: string): ShipmentStatus {
  return STATUS_MAP[nativeStatus as UrbaneBoltNativeStatus] ?? "CREATED";
}
