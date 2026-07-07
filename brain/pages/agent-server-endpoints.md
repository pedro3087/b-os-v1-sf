# Agent Server HTTP API

The Agent Server exposes a localhost-only HTTP API on port 3099 (configurable via
`MC_SERVER_PORT`), authenticated with a Bearer token (`OPENCLAW_GATEWAY_TOKEN`)
compared using `timingSafeEqual`.

Endpoints:

- `POST /chat/stream` — SSE streaming chat (primary). Intercepts `/model`, `/status`, `/compact`.
- `POST /chat` — legacy blocking chat (Telegram path).
- `POST /chat/interrupt` — gracefully interrupt the active query.
- `POST /newchat` — reset a session.
- `GET /sessions` — list all SDK sessions (shared pool with the CLI), 60s cache.
- `GET /sessions/:id/messages` — read messages from an SDK session.
- `GET /models` — available AI models.
- `GET /commands` — slash commands.
- `GET /usage?days=30` — token/cost summary from the `query_usage` SQLite table.
- `GET /schedule` — list cron jobs.
- `POST /schedule/:id/:action` — run / pause / resume a cron job.
- `GET /ops/stream` — SSE stream of real-time agent activity.
- `GET /ops/recent` — snapshot of recent ops events.

The server binds to 127.0.0.1 only and restricts CORS to `MISSION_CONTROL_ORIGIN`.
