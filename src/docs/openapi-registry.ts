import { OpenAPIRegistry, OpenApiGeneratorV3, extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import { AddressSchema, CustomerSchema, OrderCoreSchema, PackageSchema } from "../modules/orders/dto/common.dto";
import { BulkCreateOrdersSchema } from "../modules/orders/dto/bulk-order.dto";
import { ErrorCode } from "../common/errors/error-codes";
import { config } from "../config/config";

extendZodWithOpenApi(z);

const registry = new OpenAPIRegistry();

registry.register("Address", AddressSchema);
registry.register("Package", PackageSchema);
registry.register("Customer", CustomerSchema);
registry.register("CreateOrderRequest", OrderCoreSchema);
registry.register("BulkCreateOrdersRequest", BulkCreateOrdersSchema);

const OrderResponseSchema = registry.register(
  "OrderResponse",
  z.object({
    order_id: z.string(),
    courier_partner: z.string(),
    courier_order_id: z.string().nullable(),
    awb_number: z.string().nullable(),
    status: z.string(),
    failure_reason: z.string().nullable(),
    created_at: z.string(),
    updated_at: z.string(),
  }),
);

const TrackResponseSchema = registry.register(
  "TrackResponse",
  OrderResponseSchema.extend({
    tracking_history: z.array(
      z.object({
        status: z.string(),
        source: z.string(),
        occurred_at: z.string(),
      }),
    ),
  }),
);

const BatchCreateResponseSchema = registry.register(
  "BatchCreateResponse",
  z.object({
    batch_id: z.string(),
    total_count: z.number(),
    accepted_count: z.number(),
    duplicate_count: z.number(),
  }),
);

const BatchStatusResponseSchema = registry.register(
  "BatchStatusResponse",
  z.object({
    batch_id: z.string(),
    status: z.string(),
    total_count: z.number(),
    success_count: z.number(),
    failed_count: z.number(),
    items: z.array(
      z.object({
        order_id: z.string(),
        courier_partner: z.string(),
        status: z.string(),
        error_code: z.string().nullable(),
        error_message: z.string().nullable(),
      }),
    ),
  }),
);

const HealthResponseSchema = registry.register(
  "HealthResponse",
  z.object({
    status: z.string(),
    supported_couriers: z.array(z.string()),
  }),
);

const ErrorResponseSchema = registry.register(
  "ErrorResponse",
  z.object({
    success: z.literal(false),
    error: z.object({
      code: z.nativeEnum(ErrorCode),
      message: z.string(),
      details: z.array(z.object({ field: z.string(), message: z.string() })).optional(),
      supported_couriers: z.array(z.string()).optional(),
      request_id: z.string(),
    }),
  }),
);

function success<T extends z.ZodTypeAny>(dataSchema: T) {
  return z.object({ success: z.literal(true), data: dataSchema });
}

const errorResponses = {
  400: { description: "Validation error / unknown courier", content: { "application/json": { schema: ErrorResponseSchema } } },
  404: { description: "Resource not found", content: { "application/json": { schema: ErrorResponseSchema } } },
  500: { description: "Internal error", content: { "application/json": { schema: ErrorResponseSchema } } },
};

registry.registerPath({
  method: "get",
  path: "/health",
  tags: ["Health"],
  summary: "Health check",
  responses: {
    200: {
      description: "Service is healthy",
      content: { "application/json": { schema: HealthResponseSchema } },
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/api/v1/orders",
  tags: ["Orders"],
  summary: "Create a shipment order",
  request: {
    body: { content: { "application/json": { schema: OrderCoreSchema } } },
  },
  responses: {
    201: {
      description: "Order created",
      content: { "application/json": { schema: success(OrderResponseSchema) } },
    },
    200: {
      description: "Duplicate order_id — returns the existing order",
      content: { "application/json": { schema: success(OrderResponseSchema) } },
    },
    ...errorResponses,
  },
});

registry.registerPath({
  method: "get",
  path: "/api/v1/orders/{order_id}/track",
  tags: ["Orders"],
  summary: "Track a shipment order",
  request: {
    params: z.object({ order_id: z.string() }),
  },
  responses: {
    200: {
      description: "Order tracking details",
      content: { "application/json": { schema: success(TrackResponseSchema) } },
    },
    ...errorResponses,
  },
});

registry.registerPath({
  method: "post",
  path: "/api/v1/orders/{order_id}/cancel",
  tags: ["Orders"],
  summary: "Cancel a shipment order",
  request: {
    params: z.object({ order_id: z.string() }),
  },
  responses: {
    200: {
      description: "Order cancelled",
      content: { "application/json": { schema: success(OrderResponseSchema) } },
    },
    ...errorResponses,
  },
});

registry.registerPath({
  method: "post",
  path: "/api/v1/orders/bulk",
  tags: ["Batches"],
  summary: "Create a batch of shipment orders (async)",
  request: {
    body: { content: { "application/json": { schema: BulkCreateOrdersSchema } } },
  },
  responses: {
    202: {
      description: "Batch accepted for processing",
      content: { "application/json": { schema: success(BatchCreateResponseSchema) } },
    },
    ...errorResponses,
  },
});

registry.registerPath({
  method: "get",
  path: "/api/v1/orders/bulk/{batch_id}",
  tags: ["Batches"],
  summary: "Get batch processing status",
  request: {
    params: z.object({ batch_id: z.string() }),
  },
  responses: {
    200: {
      description: "Batch status",
      content: { "application/json": { schema: success(BatchStatusResponseSchema) } },
    },
    ...errorResponses,
  },
});

export function generateOpenApiDocument() {
  const generator = new OpenApiGeneratorV3(registry.definitions);
  return generator.generateDocument({
    openapi: "3.0.0",
    info: {
      title: "Currior API",
      version: "1.0.0",
      description: "Courier-agnostic REST API for creating, tracking, and cancelling shipments across multiple courier partners.",
    },
    servers: [{ url: `http://localhost:${config.port}`, description: "Local" }],
  });
}
