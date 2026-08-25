import type { Request, Response } from "express";
import { buildSuccessResponse } from "../../common/errors/error-response";
import { ordersService } from "./orders.service";
import { toOrderResponseDto, toTrackResponseDto } from "./orders.mapper";
import type { CreateOrderInput } from "./dto/create-order.dto";

export const ordersController = {
  async create(req: Request, res: Response): Promise<void> {
    const dto = req.body as CreateOrderInput;
    const { order, isDuplicate } = await ordersService.createOrder(dto);
    // A newly-created order that reaches this point always succeeded with
    // the courier — createOrder() throws (see orders.service.ts) rather
    // than returning on failure, so the controller never has to branch on
    // order.status here for the non-duplicate path.
    res.status(isDuplicate ? 200 : 201).json(buildSuccessResponse(toOrderResponseDto(order)));
  },

  async track(req: Request, res: Response): Promise<void> {
    const { order_id } = req.params;
    const { order, history } = await ordersService.trackOrder(order_id);
    res.status(200).json(buildSuccessResponse(toTrackResponseDto(order, history)));
  },

  async cancel(req: Request, res: Response): Promise<void> {
    const { order_id } = req.params;
    const order = await ordersService.cancelOrder(order_id);
    res.status(200).json(buildSuccessResponse(toOrderResponseDto(order)));
  },
};
