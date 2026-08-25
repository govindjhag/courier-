import type { Request, Response } from "express";
import { buildSuccessResponse } from "../common/errors/error-response";
import { listSupportedCouriers } from "../couriers";
import { UnknownCourierError } from "../common/errors/app-error";
import { batchesService } from "./batches.service";
import { toBatchStatusDto } from "./batches.mapper";
import type { BulkCreateOrdersInput } from "../modules/orders/dto/bulk-order.dto";

export const batchesController = {
  async create(req: Request, res: Response): Promise<void> {
    const { orders } = req.body as BulkCreateOrdersInput;

    // Fail fast on any unknown courier_partner before touching the DB —
    // matches the single-order endpoint's behavior.
    const supported = new Set(listSupportedCouriers());
    for (const order of orders) {
      if (!supported.has(order.courier_partner)) {
        throw new UnknownCourierError(order.courier_partner, Array.from(supported).sort());
      }
    }

    const result = await batchesService.createBatch(orders);
    res.status(202).json(
      buildSuccessResponse({
        batch_id: result.batchId,
        total_count: result.totalCount,
        accepted_count: result.acceptedCount,
        duplicate_count: result.duplicateCount,
      }),
    );
  },

  async getStatus(req: Request, res: Response): Promise<void> {
    const { batch_id } = req.params;
    const batch = await batchesService.getBatchStatus(batch_id);
    res.status(200).json(buildSuccessResponse(toBatchStatusDto(batch)));
  },
};
