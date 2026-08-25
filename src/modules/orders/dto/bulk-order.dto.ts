import { z } from "zod";
import { OrderCoreSchema } from "./common.dto";

export const BulkCreateOrdersSchema = z.object({
  orders: z.array(OrderCoreSchema).min(1).max(100),
});

export type BulkCreateOrdersInput = ReturnType<typeof BulkCreateOrdersSchema.parse>;
