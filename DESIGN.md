# DESIGN.md

## Architecture

The system is a straightforward ports-and-adapters (hexagonal) design applied to one boundary: the
courier integration.

```
Consumer                Our API (the "port")                  Courier ("adapter")
   │                          │                                      │
   │  POST /orders            │                                      │
   │  { courier_partner,      │                                      │
   │    ...normalized DTO }   │                                      │
   ├─────────────────────────▶│                                      │
   │                          │  orders.service.ts                   │
   │                          │    resolveCourier(courier_partner)   │
   │                          │      ──────────────────────────────▶ │  ICourierAdapter
   │                          │                                      │   .createShipment()
   │                          │                                      │      │
   │                          │                                      │      ▼  mapper.ts
   │                          │                                      │  courier-native payload
   │                          │◀──────────────────────────────────── │      │
   │                          │  NormalizedShipmentResult            │      ▼ HTTP
   │                          │                                      │  UrbaneBolt / Delhivery / ...
   │  201 { normalized        │                                      │
   │    response }            │                                      │
   │◀─────────────────────────│                                      │
```

`orders.service.ts` and `batches.service.ts` depend only on the `ICourierAdapter` interface,
resolved at runtime via `resolveCourier(courier_partner)`. They hold no reference to any concrete
courier class, ever.

## Design pattern: Adapter + Strategy, via a self-registering Factory registry

**Why this pattern**: the spec's hard constraint is that adding a courier must not require touching
controllers, DTOs, other adapters, or service logic. A plain `if/else` or `switch` on
`courier_partner` inside the service would violate this immediately — every new courier would mean
editing that switch. Instead:

- `ICourierAdapter` (`src/couriers/types.ts`) is the **Strategy** interface — `authenticate`,
  `createShipment`, `trackShipment`, `cancelShipment`, all in terms of courier-agnostic
  `Normalized*` types.
- Each courier folder is one **Adapter** implementing that interface, translating to/from the
  courier's native wire format inside its own private `*.mapper.ts`. Nothing outside the folder
  ever sees the native shape.
- `courier.registry.ts` is a **Factory registry**: `registerCourier(partner, factory)` /
  `resolveCourier(partner)`. Each adapter module calls `registerCourier` as an import-time side
  effect — a self-registering module, not a central switch statement.
- `src/couriers/index.ts` is the **single composition point**: it imports every adapter module (and
  nothing else does). Adding Delhivery is: new folder + one new `import` line here. Zero other
  files change. `MockCourier` (`src/couriers/mockcourier/`) is a second, independent adapter proving
  this — it was built and tested before UrbaneBolt existed, and nothing about it or about
  `orders.service.ts` needed to change when UrbaneBolt was added afterward.

Every adapter method throws one of exactly four typed errors (`CourierAuthError`,
`CourierClientError`, `CourierServerError`, `CourierTimeoutError` — `src/couriers/errors.ts`) so the
service layer and the global error handler branch on a fixed, courier-independent vocabulary rather
than on courier-specific error shapes.

## Database schema

Four tables (`prisma/schema.prisma`):

- **`orders`** — one row per shipment. `order_id` (client-supplied) is `UNIQUE` — this is the actual
  idempotency mechanism. Stores `courier_partner`, `courier_order_id`, `awb_number`, `status`, the
  normalized request we received (`request_payload`), and the raw payloads sent to/received from the
  courier (`courier_request_payload` / `courier_response_payload`) for audit/debugging, plus
  `failure_reason` for reconciliation.
- **`tracking_history`** — append-only. One row per status transition (on create, on a track poll,
  on cancel), each with its own raw payload and timestamp. Nothing in the repository layer exposes
  an update/delete path against this table — it's audit-by-convention. (A stricter Postgres-level
  guarantee — `REVOKE UPDATE, DELETE ON tracking_history FROM ...` — is a reasonable hardening step
  not implemented here.)
- **`batches`** — one row per bulk submission, with running `total_count` / `success_count` /
  `failed_count` counters and a `status` that flips to `COMPLETED` once all items reach a terminal
  state.
- **`batch_items`** — one row per order in a bulk submission. `orderId` here is the client-supplied
  id (not a hard FK) because a `PENDING` item's `Order` row and `BatchItem` row are created together
  in the same transaction, and `Order.batch_item_id` links back once both exist. `@@unique([batchId,
  orderId])` prevents duplicate items within one batch payload.

## Async bulk processing — trade-off

**Chosen: return `batch_id` immediately, process in the background (BullMQ + Redis), client
polls `GET /orders/bulk/{batch_id}`.**

Rejected alternative: process all N orders concurrently within the same HTTP request/response
cycle (`Promise.all` with a concurrency limit, no queue).

| | Async (chosen) | Sync-concurrent |
|---|---|---|
| HTTP response time | Bounded (\~tens of ms) regardless of batch size | Bounded by the *slowest* courier call in the batch — with 100 orders and a slow/degraded courier, this risks client/proxy timeouts |
| Retry/backoff | Natural — BullMQ's own `attempts`/`backoff` is a second retry layer on top of the adapter's internal retry, and a crashed worker simply picks the job up again | Has to be reimplemented ad hoc inside the request handler; a crash mid-request loses all progress |
| Partial courier outages | One slow/down courier doesn't block orders going to other couriers or block the client's response | Same courier mix is fine, but the client is still blocked until *everything* finishes |
| Client experience | Client gets an immediate ack and polls (or could subscribe to a webhook in a fuller build) | Client gets one big response, but only after the full batch finishes |
| Infra cost | Requires Redis + a separately-run worker process | No extra infrastructure |
| Idempotency | order_id unique constraint **and** BullMQ `jobId = order_id` (duplicate `add()` is a no-op) | order_id unique constraint only |

Given the requirement explicitly calls out "the system should remain responsive" and up to 100
orders per request (each potentially a slow external HTTP call), the async model is the correct
default for anything beyond a toy batch size — the extra Redis dependency is a small price for
bounded response times and free crash-resilience via the queue.

### Bulk flow, concretely

1. `POST /orders/bulk` validates all `courier_partner`s are registered up front (fail fast, no
   partial DB writes for a request that's wrong).
2. Single Prisma transaction: look up which `order_id`s already exist → insert `Batch` +
   `BatchItem` rows (existing ones marked `SUCCEEDED` immediately, not re-enqueued) → insert `Order`
   rows (`status: PENDING`) for genuinely-new ids. The `order_id` unique constraint is the final
   race-safety net if two requests submit the same id concurrently.
3. One BullMQ job per new item, `jobId: order_id` (queue-level idempotency, belt-and-braces on top
   of the DB constraint). Returns `202` with `{ batch_id, total_count, accepted_count,
   duplicate_count }` immediately.
4. A separate worker process (`npm run worker`) consumes jobs at `WORKER_CONCURRENCY` at a time,
   calls the same `attemptCreateShipment` path the synchronous endpoint uses (so the audit trail is
   identical either way), and updates `BatchItem`/`Batch` counters.
5. `Batch.status` flips to `COMPLETED` via an **atomic conditional UPDATE**
   (`WHERE status <> 'COMPLETED' AND success_count + failed_count >= total_count`), not
   read-then-write — this avoids a race when the last two items of a batch settle on different
   worker threads at nearly the same instant.

## Retry / backoff / reauth — two layers, intentionally

- **Adapter-level** (`retry-with-backoff.ts`, used inside every adapter): exponential backoff with
  jitter, retries only `CourierServerError` (5xx) / `CourierTimeoutError` (network/timeout) — never
  `CourierClientError` (4xx), since retrying a bad request is pointless. Configurable per-courier via
  `<PARTNER>_RETRY_MAX_ATTEMPTS` / `<PARTNER>_RETRY_BASE_DELAY_MS`.
- **Reauth-then-one-retry**: a `callWithReauth` wrapper catches `CourierAuthError` (expired/invalid
  token), forces one `authenticate()` call, retries the operation exactly once more — independent of
  the backoff loop.
- **Job-level** (BullMQ `attempts`/`backoff`, bulk flow only): a coarser outer retry around the
  *entire* job (which itself already retried internally). This means a transient outage gets
  retried at both layers — worst case is `adapterMaxAttempts × jobAttempts` real courier calls,
  which is why both are kept small by default (3 × 3 = 9 worst case with defaults; tune down for a
  real deployment). `BatchItem`/`Batch` counters only move to a terminal state on the *last* allowed
  job attempt, so a client polling mid-retry doesn't see a premature `FAILED`.
- Every failure — whichever layer ultimately gives up — is persisted: the `Order` row gets
  `status: FAILED` + `failure_reason`, and a `tracking_history` row records it, which is the
  reconciliation record the spec asks for. Every failure is also logged via `pino` with
  `order_id`, `courier_partner`, `request_id`, `error_type`, and the stack trace.

## Normalized error shape

Every endpoint, on failure, returns:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR | UNKNOWN_COURIER | ORDER_NOT_FOUND | BATCH_NOT_FOUND | COURIER_REJECTED | COURIER_UNAVAILABLE | COURIER_AUTH_FAILED | INTERNAL_ERROR | NOT_FOUND",
    "message": "human-readable, safe message",
    "details": [{ "field": "...", "message": "..." }],
    "supported_couriers": ["mock", "urbanebolt"],
    "request_id": "..."
  }
}
```

`error-handler.middleware.ts` is the single place that builds this shape — a courier's raw 4xx body
is logged (with `request_id` correlation) but never forwarded to the client; the client only ever
sees `COURIER_REJECTED`.

## Known limitations / not implemented

- UrbaneBolt's exact wire format is an unverified placeholder (see README warning) — everything
  downstream of `urbanebolt.mapper.ts` is real and tested (via `MockCourier`), but the mapper's
  field names need correcting against the actual UAT docs.
- No auth/authz on our own API (out of scope for this assignment).
- UrbaneBolt's access-token cache is in-process memory — correct for one worker instance, not for a
  horizontally-scaled worker fleet (would want Redis-backed token caching there).
- No webhook receiver for courier-pushed status updates — `GET /orders/{id}/track` actively polls
  the courier instead. Given the docs weren't confirmed to expose webhooks, this was the safer
  assumption.
