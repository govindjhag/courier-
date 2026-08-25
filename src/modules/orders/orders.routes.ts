import { Router } from "express";
import { asyncHandler } from "../../common/middleware/async-handler";
import { validateBody } from "../../common/middleware/validate.middleware";
import { CreateOrderSchema } from "./dto/create-order.dto";
import { ordersController } from "./orders.controller";

export const ordersRouter = Router();

ordersRouter.post("/", validateBody(CreateOrderSchema), asyncHandler(ordersController.create));
ordersRouter.get("/:order_id/track", asyncHandler(ordersController.track));
ordersRouter.post("/:order_id/cancel", asyncHandler(ordersController.cancel));
