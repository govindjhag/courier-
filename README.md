# Currior — Multi-Courier Integration Platform

A courier-agnostic REST API for creating, tracking, and cancelling shipments across multiple
courier partners through one unified contract. Internal consumers never see a courier's native
payload shape — they pass a `courier_partner` field and our own normalized schema.

See [`DESIGN.md`](./DESIGN.md) for the architecture write-up, design pattern rationale, DB schema,
and trade-offs.

## Stack

Node.js + TypeScript + Express + Prisma (PostgreSQL) + BullMQ (Redis) for async bulk processing.

## Prerequisites

- Node.js 20+
- Docker (for local Postgres + Redis via `docker-compose.yml`)

## Running locally

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Configure environment variables**

   ```bash
   cp .env.example .env        # edit if you need non-default ports/credentials
   ```

3. **Start Postgres + Redis** (and Adminer, a DB UI at `http://localhost:8080`)

   ```bash
   docker compose up -d
   ```

4. **Apply the DB schema and generate the Prisma client**

   ```bash
   npx prisma migrate dev      # applies prisma/migrations; generates the client as part of this
   ```

5. **Start the API and the worker** — these are **separate processes** (see
   [`DESIGN.md`](./DESIGN.md#async-bulk-processing-trade-off) for why), so run each in its own
   terminal:

   ```bash
   npm run dev       # terminal 1 — HTTP API on :3000 (auto-reloads on change)
   npm run worker    # terminal 2 — BullMQ worker that processes bulk-order jobs
   ```

6. **Verify it's up** — `GET /health` also returns the list of currently-registered couriers:

   ```bash
   curl http://localhost:3000/health
   # {"status":"ok","supported_couriers":["mock","urbanebolt"]}
   ```

   Then open `http://localhost:3000/docs` for the interactive Swagger UI (see below).

### Troubleshooting (Windows)

- **`Invalid environment configuration` on startup** — `.env` is missing or incomplete; re-check
  step 2. `docker compose` and `npm run dev`/`npm run worker` all read from `.env` via
  `src/config/config.ts`, which fails fast if a required variable isn't set.
- **`EPERM: operation not permitted, rename ... query_engine-windows.dll.node`** during
  `prisma migrate dev` / `prisma generate` — a previous `tsx watch` (API or worker) process is still
  running and has the Prisma engine DLL locked. Stop any leftover `node`/`tsx` processes for this
  project (Task Manager, or `Get-Process node` in PowerShell) and re-run the Prisma command.

## API docs (Swagger UI)

Interactive docs for every endpoint (create/track/cancel an order, create/check a bulk batch) are
served at:

```
http://localhost:3000/docs
```

Use "Try it out" on any endpoint to send real requests to the running API from the browser. The raw
OpenAPI 3.0 spec (generated from the same Zod schemas used for request validation) is available at
`GET /docs.json`.

## Environment variables

| Variable | Description | Default |
|---|---|---|
| `NODE_ENV` | `development` \| `test` \| `production` | `development` |
| `PORT` | API port | `3000` |
| `LOG_LEVEL` | pino log level | `info` |
| `DATABASE_URL` | Postgres connection string | — |
| `REDIS_URL` | Redis connection string (BullMQ) | — |
| `WORKER_CONCURRENCY` | Concurrent jobs the worker processes at once | `5` |
| `BULLMQ_JOB_ATTEMPTS` | Job-level retry attempts (outer retry layer) | `3` |
| `BULLMQ_BACKOFF_BASE_DELAY_MS` | Job-level backoff base delay | `1000` |
| `URBANEBOLT_BASE_URL` | UrbaneBolt UAT base URL | — |
| `URBANEBOLT_API_KEY` / `URBANEBOLT_API_SECRET` | UrbaneBolt credentials | — |
| `URBANEBOLT_TIMEOUT_MS` | Per-request timeout | `10000` |
| `URBANEBOLT_RETRY_MAX_ATTEMPTS` / `URBANEBOLT_RETRY_BASE_DELAY_MS` | Adapter-level retry (inner retry layer) | `3` / `500` |
| `MOCKCOURIER_FAILURE_RATE` | 0–1, simulated transient failure rate | `0` |
| `MOCKCOURIER_LATENCY_MS` | Simulated call latency | `200` |
| `MOCKCOURIER_RETRY_MAX_ATTEMPTS` / `MOCKCOURIER_RETRY_BASE_DELAY_MS` | MockCourier's own adapter-level retry | `3` / `200` |

All config is env-driven — see `src/config/env.schema.ts` / `src/config/config.ts`. Nothing else in
the codebase reads `process.env` directly.

**⚠️ UrbaneBolt field mapping is a placeholder.** The linked UAT API docs
(`https://bit.ly/ease-commerce-assignment`) render through a JS-based Postman documenter page that
couldn't be scraped while building this. `src/couriers/urbanebolt/urbanebolt.types.ts` and
`urbanebolt.mapper.ts` are built against a best-guess, clearly-marked placeholder contract. Fixing
the field names once the real docs are available is a change confined to that one folder — see
"How to add a new courier" below for why that's guaranteed by the architecture.

## Testing

```bash
npm test              # unit + integration (needs docker compose services running)
npm run test:unit     # fast, no external services
npm run test:integration
```

Integration tests hit the real Postgres/Redis from `docker-compose.yml` using the `mock` courier
(no network calls) and randomly-generated `order_id`s so they never collide with each other or with
manual testing data.

## API

All endpoints are under `/api/v1`. Every response is wrapped in either
`{ "success": true, "data": ... }` or `{ "success": false, "error": {...} }` — see DESIGN.md for the
full error shape.

| Method | Path | Description |
|---|---|---|
| `POST` | `/orders` | Create a shipment (synchronous) |
| `GET` | `/orders/{order_id}/track` | Poll the courier for current status + return tracking history |
| `POST` | `/orders/{order_id}/cancel` | Cancel a shipment |
| `POST` | `/orders/bulk` | Submit up to 100 orders; returns a `batch_id` immediately |
| `GET` | `/orders/bulk/{batch_id}` | Poll batch status + per-order results |

See [`postman/currior.postman_collection.json`](./postman/currior.postman_collection.json) or
[`docs/curl-examples.md`](./docs/curl-examples.md) for ready-to-run examples of every endpoint,
including error cases.

## How to add a new courier

This is the core architectural requirement of this project: adding a courier must not touch
controllers, routes, unified DTOs, business logic, or any other courier's code.

1. Create `src/couriers/<partner>/` with:
   - `<partner>.types.ts` — the courier's native request/response shapes
   - `<partner>.mapper.ts` — translates our `NormalizedOrderInput` ↔ the courier's native payloads,
     and maps the courier's status strings onto our `ShipmentStatus` enum
   - `<partner>.client.ts` — a thin HTTP wrapper; every method throws one of `CourierAuthError` /
     `CourierClientError` / `CourierServerError` / `CourierTimeoutError` (see `src/couriers/errors.ts`)
   - `<partner>.adapter.ts` — implements `ICourierAdapter` (see `src/couriers/types.ts`), wraps calls
     in `retryWithBackoff` + a reauth-on-401 wrapper, and calls `registerCourier("<partner>", () => new YourAdapter())`
     at module load time
2. Add one line to `src/couriers/index.ts`: `import "./<partner>/<partner>.adapter";`
3. Add the courier's config block to `env.schema.ts` / `config.ts` and `.env.example`.

That's it — `orders.service.ts` and `batches.service.ts` only ever call
`resolveCourier(dto.courier_partner)`; they have no knowledge of which couriers exist.
`src/couriers/mockcourier/` is a complete, working second adapter that demonstrates exactly this —
read it as the minimal reference implementation.

## Assumptions

- `order_id` is client-supplied and is the idempotency key (unique DB constraint + BullMQ `jobId`)
  — the spec says "idempotent on the order_id field," which only makes sense if the caller controls it.
- No authentication/authorization on our own API — out of scope for this assignment.
- UrbaneBolt's exact request/response field names are unverified placeholders (see warning above).
- Single-tenant; no multi-region/multi-instance worker coordination beyond what BullMQ/Postgres
  already provide.
- The in-memory access-token cache in `UrbaneBoltAdapter` is per-process — fine for one API instance
  + one worker instance; a multi-worker-instance deployment would want the token cached in Redis
  instead (documented as a known limitation, not implemented).
