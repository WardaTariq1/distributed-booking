# Reserve Core
Manage resources and reservations with transaction-safe overlap prevention and idempotent booking requests.

## Run locally
Requires Node.js 22.13+ (24 recommended). The standalone HTTP service uses Node's SQLite and does not require npm dependencies.
1. Copy `.env.example` to `.env`.
2. Run `npm start`, then open http://127.0.0.1:3000.
3. Run `npm test` to exercise the domain and HTTP routes.

5. Optional NestJS transport: run `npm install`, then `npm run start:nest` instead of the standalone server. It serves the API; use the React console when included or an API client.

Set `APP_API_KEY` for bearer authentication before sharing the service. It binds to localhost by default. Configure an OpenAI-compatible provider using the server-side AI variables only where applicable. No provider keys are embedded. Keep the SQLite file on a persistent volume; do not commit it.

## API
- `POST /api/resources` — Register resource. Example: `{"name": "Court A"}`
- `GET /api/resources` — List resources. Example: `{}`
- `POST /api/availability` — Check availability. Example: `{"resourceId": "paste-resource-id", "start": "2027-01-01T09:00:00Z", "end": "2027-01-01T10:00:00Z"}`
- `POST /api/book` — Reserve interval. Example: `{"resourceId": "paste-resource-id", "customer": "Alex", "start": "2027-01-01T09:00:00Z", "end": "2027-01-01T10:00:00Z", "requestKey": "booking-001"}`
- `GET /api/bookings` — Reservations. Example: `{}`
- `POST /api/cancel` — Cancel reservation. Example: `{"id": "paste-booking-id"}`

## Architecture
The domain module owns schema setup, input validation and workflows; the HTTP adapter handles JSON transport, authentication and safe errors. SQLite persists application state. The browser console exposes every documented workflow. Tests use isolated in-memory databases. Container configuration is included.

## Scope and deployment notes
Atomic overlap prevention uses SQLite write transactions on a single shared database file. This is a single-store reference architecture; a true multi-node service needs PostgreSQL exclusion constraints or a distributed coordination layer.
The standalone service is intended for local development and demonstration; public deployment requires TLS, individual authentication and authorization, monitoring, backups, rate limiting and environment-specific security review. Optional React/NestJS builds require package installation.


## PostgreSQL / NestJS deployment
Install dependencies with `npm install`, start `docker compose -f compose.postgres.yaml up -d`, set DATABASE_URL, and run `npm run start:postgres`. This alternative API implements range exclusion constraints, row locks and idempotent transactions across processes sharing PostgreSQL. The development database password must be replaced outside local testing. Its integration requires Docker/PostgreSQL/NestJS dependency installation; SQLite workflows are the locally tested mode.
