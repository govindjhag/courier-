import { z } from "zod";

export const AddressSchema = z.object({
  line1: z.string().min(1),
  line2: z.string().optional(),
  city: z.string().min(1),
  state: z.string().min(1),
  pincode: z.string().min(1),
  country: z.string().min(1),
});

export const PackageSchema = z.object({
  weight_kg: z.number().positive(),
  dimensions_cm: z
    .object({ length: z.number().positive(), width: z.number().positive(), height: z.number().positive() })
    .optional(),
  description: z.string().optional(),
});

export const CustomerSchema = z.object({
  name: z.string().min(1),
  phone: z.string().min(1),
  email: z.string().email().optional(),
});

export const OrderCoreSchema = z.object({
  order_id: z.string().min(1),
  courier_partner: z.string().min(1),
  pickup_address: AddressSchema,
  delivery_address: AddressSchema,
  package: PackageSchema,
  payment_mode: z.enum(["PREPAID", "COD"]),
  cod_amount: z.number().nonnegative().optional(),
  customer: CustomerSchema,
});

export type OrderCoreInput = z.infer<typeof OrderCoreSchema>;
