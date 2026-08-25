import type { ShipmentStatus } from "@prisma/client";

export interface Address {
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
}

export interface PackageDetails {
  weightKg: number;
  dimensionsCm?: { length: number; width: number; height: number };
  description?: string;
}

export interface CustomerDetails {
  name: string;
  phone: string;
  email?: string;
}

/// Courier-agnostic input to createShipment — this is what orders.service.ts
/// builds from the unified request DTO. No adapter-specific fields here.
export interface NormalizedOrderInput {
  orderId: string;
  pickupAddress: Address;
  deliveryAddress: Address;
  package: PackageDetails;
  paymentMode: "PREPAID" | "COD";
  codAmount?: number;
  customer: CustomerDetails;
}

export interface NormalizedShipmentResult {
  courierOrderId: string;
  awbNumber: string | null;
  status: ShipmentStatus;
  rawRequest: unknown;
  rawResponse: unknown;
}

export interface NormalizedTrackingEvent {
  status: ShipmentStatus;
  occurredAt: Date;
  rawPayload: unknown;
}

export interface NormalizedTrackingResult {
  status: ShipmentStatus;
  events: NormalizedTrackingEvent[];
  rawResponse: unknown;
}

export interface NormalizedCancelResult {
  status: ShipmentStatus;
  rawRequest: unknown;
  rawResponse: unknown;
}

/// The port every courier adapter implements. orders.service.ts and
/// batches worker code depend only on this interface, resolved via
/// courier.registry.ts — never on a concrete adapter class.
export interface ICourierAdapter {
  readonly courierPartner: string;

  authenticate(): Promise<void>;

  createShipment(input: NormalizedOrderInput): Promise<NormalizedShipmentResult>;

  trackShipment(input: { courierOrderId: string; awbNumber?: string | null }): Promise<NormalizedTrackingResult>;

  cancelShipment(input: {
    courierOrderId: string;
    awbNumber?: string | null;
  }): Promise<NormalizedCancelResult>;
}
