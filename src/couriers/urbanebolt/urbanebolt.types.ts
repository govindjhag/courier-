/// UrbaneBolt-native wire shapes. PLACEHOLDER: the linked UAT API docs
/// (https://bit.ly/ease-commerce-assignment) render via a JS Postman
/// documenter page that could not be scraped headlessly while scaffolding
/// this project. Every field below is a best-guess based on standard
/// courier-API conventions and MUST be corrected against the real docs
/// before this adapter is used against an actual UrbaneBolt UAT endpoint.
/// Because urbanebolt.mapper.ts is the only place these types are consumed,
/// fixing them is a one-file change — nothing outside this folder needs to
/// change. See DESIGN.md "Open Questions".

export interface UrbaneBoltAuthResponse {
  access_token: string;
  expires_in: number; // seconds
}

export interface UrbaneBoltAddress {
  address_line1: string;
  address_line2?: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
}

export interface UrbaneBoltCreateShipmentRequest {
  reference_id: string; // our orderId
  pickup: UrbaneBoltAddress;
  drop: UrbaneBoltAddress;
  package: {
    weight: number; // kg
    length_cm?: number;
    width_cm?: number;
    height_cm?: number;
    description?: string;
  };
  payment_mode: "PREPAID" | "COD";
  cod_amount?: number;
  consignee: { name: string; phone: string; email?: string };
}

export interface UrbaneBoltCreateShipmentResponse {
  shipment_id: string;
  awb_number: string;
  status: string; // courier-native status string, see urbanebolt.mapper.ts
}

export interface UrbaneBoltTrackResponse {
  shipment_id: string;
  status: string;
  history: Array<{ status: string; timestamp: string }>;
}

export interface UrbaneBoltCancelResponse {
  shipment_id: string;
  status: string;
}

export type UrbaneBoltNativeStatus =
  | "ORDER_CREATED"
  | "PICKUP_SCHEDULED"
  | "PICKED_UP"
  | "IN_TRANSIT"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED"
  | "FAILED";
