import { Router } from "express";
import { asyncHandler } from "../common/middleware/async-handler";
import { validateBody } from "../common/middleware/validate.middleware";
import { BulkCreateOrdersSchema } from "../modules/orders/dto/bulk-order.dto";
import { batchesController } from "./batches.controller";

export const batchesRouter = Router();

batchesRouter.post("/", validateBody(BulkCreateOrdersSchema), asyncHandler(batchesController.create));
batchesRouter.get("/:batch_id", asyncHandler(batchesController.getStatus));
