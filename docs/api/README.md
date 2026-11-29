# TradeX API Documentation & OpenAPI Specification

TradeX provides an OpenAPI 3.1 compatible RESTful API designed with predictable resource-oriented URLs, JSON-encoded bodies, standard HTTP response codes, and strict schema validation.

---

## 1. Specification Files & Live Explorer

- **Machine-Readable OpenAPI Spec:** [openapi.json](openapi.json) (OpenAPI 3.1.0 document with 50+ paths and component schemas).
- **Interactive Swagger UI:** Available in development at:
  ```
  http://localhost:5000/api/docs
  ```
  And raw JSON specification at `http://localhost:5000/api/docs.json`.
- **Production Access:** In production environments, Swagger UI is disabled by default or protected with HTTP Basic Authentication (`SWAGGER_AUTH_USER` and `SWAGGER_AUTH_PASS`).

---

## 2. API Conventions & Envelopes

### 2.1. Success Response Envelope

All successful requests return HTTP 200 or 201 with a consistent envelope:

```json
{
  "success": true,
  "data": { ... },
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 100,
    "totalPages": 5
  },
  "requestId": "req_1714529384729"
}
```

### 2.2. Error Response Envelope

All client or server errors return appropriate 4xx or 5xx status codes with a structured error object:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request body",
    "details": [
      {
        "field": "quantity",
        "message": "Quantity must be an integer greater than 0"
      }
    ]
  },
  "requestId": "req_1714529384729"
}
```

---

## 3. Core Resource Endpoints

| Resource Group       | Path                | Key Endpoints                                                                       | Auth Required |
| -------------------- | ------------------- | ----------------------------------------------------------------------------------- | ------------- |
| **System**           | `/health`, `/ready` | Liveness & MongoDB connectivity probes                                              | No            |
| **Authentication**   | `/api/v1/auth`      | `/register`, `/login`, `/refresh`, `/logout`, `/forgot-password`, `/reset-password` | Mixed         |
| **Market Data**      | `/api/v1/market`    | `/stocks`, `/quote/:symbol`, `/candle/:symbol`, `/search`                           | No            |
| **Watchlist**        | `/api/v1/watchlist` | `GET /`, `POST /:symbol`, `DELETE /:symbol`                                         | User          |
| **Trading Engine**   | `/api/v1/orders`    | `POST /`, `POST /estimate`, `GET /`, `GET /:id`, `DELETE /:id`                      | User          |
| **Portfolio**        | `/api/v1/portfolio` | `/summary`, `/holdings`, `/allocation`, `/daily-pl`                                 | User          |
| **Ledger & History** | `/api/v1/ledger`    | `GET /trades`, `GET /transactions`                                                  | User          |
| **User Profile**     | `/api/v1/users`     | `GET /me`, `PATCH /me`, `DELETE /me`                                                | User          |
| **Admin Console**    | `/api/v1/admin`     | `/stats`, `/users`, `/stocks`, `/orders`, `/audit-logs`, `/settings`, `/reauth`     | Admin         |

---

## 4. Importing Into API Clients

### Postman / Insomnia

1. Open Postman or Insomnia.
2. Select **Import** → Choose [docs/api/openapi.json](openapi.json).
3. Postman will automatically generate a complete request collection with schemas, query parameters, and example bodies.
