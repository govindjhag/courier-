# curl examples

Base URL assumed: `http://localhost:3000`

## Health check

```bash
curl http://localhost:3000/health
```

## Create an order (mock courier)

```bash
curl -X POST http://localhost:3000/api/v1/orders \
  -H "Content-Type: application/json" \
  -d '{
    "order_id": "ord-1001",
    "courier_partner": "mock",
    "pickup_address": {"line1":"221B Baker St","city":"Mumbai","state":"MH","pincode":"400001","country":"IN"},
    "delivery_address": {"line1":"1600 Amphitheatre Pkwy","city":"Delhi","state":"DL","pincode":"110001","country":"IN"},
    "package": {"weight_kg": 1.5, "description": "Books"},
    "payment_mode": "PREPAID",
    "customer": {"name":"Jane Doe","phone":"9999999999","email":"jane@example.com"}
  }'
```

## Create an order (UrbaneBolt — field names pending doc confirmation, see README)

```bash
curl -X POST http://localhost:3000/api/v1/orders \
  -H "Content-Type: application/json" \
  -d '{
    "order_id": "ord-1002",
    "courier_partner": "urbanebolt",
    "pickup_address": {"line1":"221B Baker St","city":"Mumbai","state":"MH","pincode":"400001","country":"IN"},
    "delivery_address": {"line1":"1600 Amphitheatre Pkwy","city":"Delhi","state":"DL","pincode":"110001","country":"IN"},
    "package": {"weight_kg": 2.0},
    "payment_mode": "COD",
    "cod_amount": 500,
    "customer": {"name":"John Smith","phone":"8888888888"}
  }'
```

## Track an order

```bash
curl http://localhost:3000/api/v1/orders/ord-1001/track
```

## Cancel an order

```bash
curl -X POST http://localhost:3000/api/v1/orders/ord-1001/cancel
```

## Bulk create (mixed couriers, up to 100 orders)

```bash
curl -X POST http://localhost:3000/api/v1/orders/bulk \
  -H "Content-Type: application/json" \
  -d '{
    "orders": [
      {
        "order_id": "bulk-1",
        "courier_partner": "mock",
        "pickup_address": {"line1":"1 Pickup St","city":"Mumbai","state":"MH","pincode":"400001","country":"IN"},
        "delivery_address": {"line1":"1 Drop St","city":"Delhi","state":"DL","pincode":"110001","country":"IN"},
        "package": {"weight_kg": 1.5},
        "payment_mode": "PREPAID",
        "customer": {"name":"Jane Doe","phone":"9999999999"}
      },
      {
        "order_id": "bulk-2",
        "courier_partner": "urbanebolt",
        "pickup_address": {"line1":"1 Pickup St","city":"Mumbai","state":"MH","pincode":"400001","country":"IN"},
        "delivery_address": {"line1":"1 Drop St","city":"Delhi","state":"DL","pincode":"110001","country":"IN"},
        "package": {"weight_kg": 1.0},
        "payment_mode": "PREPAID",
        "customer": {"name":"John Smith","phone":"8888888888"}
      }
    ]
  }'
```

Response: `202 Accepted` with `{ "success": true, "data": { "batch_id": "...", "total_count": 2, "accepted_count": 2, "duplicate_count": 0 } }`.

## Poll a batch's status

```bash
curl http://localhost:3000/api/v1/orders/bulk/<batch_id>
```

## Error cases

**Unknown courier** — 400 with the supported list:

```bash
curl -X POST http://localhost:3000/api/v1/orders \
  -H "Content-Type: application/json" \
  -d '{"order_id":"bad-1","courier_partner":"dhl","pickup_address":{},"delivery_address":{},"package":{"weight_kg":1},"payment_mode":"PREPAID","customer":{"name":"x","phone":"x"}}'
```

**Validation error** — 400 with field-level details:

```bash
curl -X POST http://localhost:3000/api/v1/orders \
  -H "Content-Type: application/json" \
  -d '{"order_id":"bad-2"}'
```

**Order not found** — 404:

```bash
curl http://localhost:3000/api/v1/orders/does-not-exist/track
```
