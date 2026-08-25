import { OrderCoreSchema } from "./common.dto";

export const CreateOrderSchema = OrderCoreSchema;
export type CreateOrderInput = ReturnType<typeof CreateOrderSchema.parse>;
