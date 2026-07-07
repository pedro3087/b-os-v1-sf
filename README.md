# Business OS

An AI-powered operating system for your business. Three production-ready components that work together or independently: a **web dashboard** (Mission Control), a **persistent AI agent** that runs the real Claude Code CLI on your machine (Agent Server), and a **personal finance tracker** with an AI CFO (Finance OS) — plus a **long-term memory layer** ([GBrain](https://github.com/garrytan/gbrain)) that gives every AI surface cited, searchable recall.

> Not a chatbot wrapper. The Agent Server literally spawns the same `claude` process you use in your terminal — with all your tools, skills, memory, and context — and makes it reachable from your phone via Telegram or the Mission Control PWA.

📖 **New here? Read the [User Manual](docs/USER_MANUAL.md)** — how to use every surface, day-to-day recipes, diagrams, and troubleshooting. This README covers architecture and setup.

---

## Table of Contents

- [Architecture](#architecture)
- [Business Use Cases](#business-use-cases)
- [Components](#components)
  - [Mission Control](#1-mission-control--web-dashboard-pwa)
  - [Agent Server](#2-agent-server--persistent-ai-agent)
  - [Finance OS](#3-finance-os--personal-finance--ai-cfo)
- [GBrain — Long-Term Memory Layer](#gbrain--long-term-memory-layer)
- [Tech Stack](#tech-stack)
- [Setup](#setup)
- [Usage](#usage)
- [Customization](#customization)
- [Security](#security)
- [Repository Structure](#repository-structure)

---

## Architecture

```
You (Browser / Telegram / Phone / Claude Code CLI)
    |
    ├── Mission Control ──> Web dashboard (Next.js 16, PWA, Vercel)
    |       ├── Kanban board, AI chat, activity feed, ops monitor
    |       ├── Cron job management, calendar, Excalidraw drawing
    |       ├── Web Push notifications (agent finishes → phone buzzes)
    |       └── Chat ──→ Agent Server (localhost:3099)
    |
    ├── Agent Server ──> Claude Agent SDK on your machine
    |       ├── Telegram bot (grammY) — talk to your AI from anywhere
    |       ├── Dual-sector memory (SQLite + FTS5, learns about you)
    |       ├── Cron scheduler (daily briefings, autonomous tasks)
    |       ├── Voice I/O (Groq Whisper STT + ElevenLabs TTS)
    |       └── HTTP API for Mission Control (SSE streaming)
    |
    └── Finance OS ──> Personal finance tracker (Next.js 16, Vercel)
            ├── Transactions, recurring + annual expenses
            ├── Reports, charts, business-health calculator
            └── AI CFO agent (OpenRouter: Claude / Gemini)

    GBrain (memory layer, via MCP) ──> available to EVERY Claude surface
            ├── Hybrid-search knowledge base (PGLite → Supabase pgvector)
            ├── Cited answers: search / query / put_page tools
            └── brain/ workspace in this repo (seed pages, docs)
```

### How everything talks to each other

```mermaid
flowchart TD
    U["👤 You"]
    U -->|Browser / PWA| MC["Mission Control<br/>(Next.js 16 · Vercel)"]
    U -->|Telegram| TG["Telegram Bot<br/>(grammY)"]
    U -->|Terminal| CLI["Claude Code CLI"]
    U -->|Browser| FIN["Finance OS<br/>(Next.js 16 · Vercel)"]

    MC -->|"HTTP + SSE<br/>Bearer token"| AS["Agent Server<br/>localhost:3099"]
    TG --> AS
    AS -->|spawns| SDK["Claude Agent SDK<br/>(the real `claude` process)"]
    CLI --> POOL
    SDK <--> POOL["Shared session pool<br/>~/.claude/projects/&lt;cwd&gt;/*.jsonl"]
    AS -->|"webhooks: start/end/error"| MC
    AS -->|voice| GROQ["Groq Whisper (STT)"]
    AS -->|voice| EL["ElevenLabs (TTS)"]
    AS --> SQL["SQLite<br/>sessions · memories · cron · usage"]

    MC --> SB[("Supabase<br/>PostgreSQL + Auth + RLS")]
    FIN --> SB
    FIN -->|AI CFO| OR["OpenRouter<br/>Claude / Gemini"]

    SDK -.->|"MCP (user scope)"| GB["GBrain MCP server<br/>gbrain serve"]
    CLI -.->|MCP| GB
    GB --> BRAIN[("Brain DB<br/>PGLite → Supabase pgvector")]
```

### How memory flows through GBrain

```mermaid
flowchart LR
    subgraph Surfaces["Every Claude surface"]
        T["Terminal<br/>(Claude Code CLI)"]
        TG2["Telegram bot"]
        MC2["Mission Control chat"]
        CR["Cron jobs"]
    end

    Surfaces -->|"mcp__gbrain__ tools:<br/>search · query · put_page"| SERVE["gbrain serve<br/>(spawned per session, stdio)"]
    SERVE --> DB[("~/.gbrain/brain.pglite<br/>hybrid search: keyword + vector")]
    PAGES["brain/pages/*.md<br/>(version-controlled seed pages)"] -->|gbrain import| DB
    TURNS["Every conversation turn<br/>(Telegram + MC chat)"] -->|"brain.ts adapter<br/>→ ~/.gbrain/inbox/ (redacted, idempotent)"| IMP["debounced gbrain import<br/>(deterministic, no LLM)"]
    IMP --> DB
    DREAM["brain-dream cron (3 AM)<br/>session summaries + gbrain dream"] --> DB
```

One MCP registration covers everything: the Agent Server spawns every session with `settingSources: ['project', 'user']`, so the user-scope gbrain server is inherited by the terminal, Telegram, Mission Control chat, and cron — zero code changes.

### Unified session architecture

Agent Server and the Claude Code CLI share the same session storage (`~/.claude/projects/<encoded-cwd>/<session-id>.jsonl`), which means:

- Conversations started in Claude Code appear in the Mission Control sidebar (with a CLI badge).
- Conversations started in Mission Control can be continued in the terminal via `claude --resume`.
- Each Mission Control chat session maps to its own SDK session (isolated context).
- SDK sessions are the source of truth; Supabase stores messages for persistence and search.

### Cron session categories

Scheduled jobs are grouped by category, and each category shares **one SDK session per ISO week** (e.g. `2026-W27`). Claude keeps context between runs of the same kind of job (yesterday's briefing informs today's) while weekly rotation prevents unbounded session growth.

```
cron-reports:      daily-summary      (every day, 9 AM)
cron-maintenance:  system-health      (Mondays, 2 AM)
```

---

## Business Use Cases

What you can actually run on this repo:

| Use case | How |
|----------|-----|
| **AI chief-of-staff on your phone** | Message your Telegram bot or the Mission Control PWA from anywhere; the agent runs on your machine with full tool access (files, shell, browsers, MCPs, skills). |
| **Daily automated briefings** | Cron scheduler runs prompts autonomously ("summarize my inbox and calendar at 9 AM") and delivers results to Telegram + the dashboard. |
| **Task / project management** | Kanban board with drag & drop, labels, assignees, saved views, task relations, templates, and batch actions. Agent events auto-create/update tasks. |
| **Hands-free voice assistant** | Send a Telegram voice note → Groq Whisper transcribes → Claude answers → ElevenLabs speaks the reply back as a voice message. |
| **An assistant that learns you** | Dual-sector memory: semantic facts ("I prefer…", "my business is…") persist long-term; episodic conversation decays. FTS5 search injects relevant memories into each conversation. |
| **A shared brain across all surfaces** | GBrain memory layer via MCP: save a fact from the terminal, retrieve it (with citation) from Telegram, Mission Control chat, or a cron job. Version-controlled knowledge pages in `brain/`. |
| **Personal / small-business finances** | Log income, expenses, and transfers; auto-generate transactions from recurring monthly and annual expenses; monthly reports and charts. |
| **AI financial analysis** | The AI CFO reads your live transaction data and answers questions, streams structured insights (analyze / calculate / recommend / alert), and supports images and web search. |
| **Business health scoring** | Calculator wizard computes survival (margin, break-even, runway), growth (CAC, LTV, retention), and efficiency (revenue/employee) metrics benchmarked by industry. |
| **Real-time agent observability** | `/activity` and `/ops` pages stream every tool call, session start, cron run, and error live via SSE — with token usage and cost tracking. |
| **Visual thinking / diagrams** | Excalidraw whiteboard with Mermaid-to-Excalidraw conversion, drawing persistence, an AI chat panel per drawing, and AI image generation injected onto the canvas. |
| **Mobile push workflows** | Fire a long task from your phone, close the app, get a Web Push notification when the agent finishes. |
| **Email & calendar automation** | Bundled `google-workspace` skill (gog CLI) lets the agent manage Gmail and Google Calendar. |

---

## Components

### 1. Mission Control — Web Dashboard (PWA)

The command center. Installable on your phone as a PWA (standalone display, offline fallback, push notifications).

**Pages:**

| Route | What it does |
|-------|-------------|
| `/` | Kanban board / list view — tasks, drag & drop (dnd-kit), labels, assignees, filters, batch actions, templates |
| `/chat` | AI chat with SSE streaming, voice input/output, image support, model picker, slash commands, collapsible thinking blocks, usage badges |
| `/activity` | Activity feed + sessions/conversations monitor |
| `/ops` | Real-time agent operations log (live SSE stream of tool calls) |
| `/cron` | Cron job management UI (run / pause / resume) |
| `/brain` | GBrain knowledge search — cited results from the memory layer (owner-only, read-only) |
| `/calendar` | Calendar view (role-gated) |
| `/conversations` | Conversation feed |
| `/draw`, `/draw/[id]` | Excalidraw whiteboard with Mermaid conversion and per-drawing AI chat |
| `/team/[id]`, `/profile`, `/settings` | Team member detail, profile, settings |
| `(auth)` group | Login, signup, forgot/update password, check email |

**API routes** (all Supabase-authed; webhooks use bearer tokens):

- `api/chat/*` — proxies to Agent Server: `stream` (SSE), `complete`, `interrupt`, `commands`, `models`, `sessions`, `title`, `transcribe` (STT), `tts`
- `api/cron/*` — list jobs, run/pause/resume actions
- `api/notifications/*` — Web Push subscribe + send (VAPID)
- `api/openclaw/event` — inbound webhook from Agent Server (creates activity, updates tasks, fires push notifications)
- `api/openclaw/action` — outbound actions to the agent gateway
- `api/draw`, `api/calendar` — drawing persistence, calendar events

**Architecture:** feature-first (`src/features/{tasks,chat,draw,agents,activity,conversations,cron,ops,calendar,notifications,search,auth,dashboard}`), each feature self-contained with `components/`, `hooks/`, `services/`, `stores/`, `types/`.

**Auth:** Supabase Auth (SSR cookies via `@supabase/ssr`) + Next.js middleware. Email allowlist (`ALLOWED_EMAILS`) — non-allowlisted users are signed out. Owner vs member roles gate features and default views.

### 2. Agent Server — Persistent AI Agent

A Node.js daemon on your machine that wraps the Claude Agent SDK. Runs 24/7 as a background service (launchd / systemd / PM2).

**Source layout (`src/`):**

| File | Purpose |
|------|---------|
| `index.ts` | Entrypoint: PID lock, SDK pre-warm (~20x faster first query), memory decay sweep, graceful shutdown |
| `agent.ts` | SDK wrapper — `runAgent()` (buffered) + `runAgentStream()` (SSE events); `bypassPermissions`, session resume, 10-min timeout, usage tracking |
| `bot.ts` | grammY Telegram bot — text/voice/photo/document handling, auth-gated to `ALLOWED_CHAT_ID` |
| `server.ts` | HTTP API for Mission Control (localhost-only, timing-safe bearer auth, CORS-restricted) |
| `scheduler.ts` | Cron engine — 60s poll, race-safe task claiming, category-based session reuse |
| `memory.ts` | Dual-sector memory — semantic/episodic classification, FTS5 search, salience decay |
| `db.ts` | SQLite (WAL) — sessions, memories + FTS5, scheduled tasks, usage, cron sessions |
| `voice.ts` | Groq Whisper STT (`whisper-large-v3`) + ElevenLabs TTS (`eleven_flash_v2_5`) |
| `security.ts` | Prompt-injection defense, SSRF-guarded URL downloads, secret redaction |
| `ops-logger.ts` | Real-time event bus (ring buffer + SSE) feeding the `/ops` dashboard |
| `mc-client.ts` | Webhooks to Mission Control (`start` / `end` / `error`, cron results) |
| `schedule-cli.ts` | CLI for cron task management |

**HTTP API** (port 3099, `Bearer OPENCLAW_GATEWAY_TOKEN`):

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/chat/stream` | POST | SSE streaming chat (primary) — also handles `/model`, `/status`, `/compact` |
| `/chat` | POST | Legacy blocking chat |
| `/chat/interrupt` | POST | Gracefully interrupt the active query |
| `/newchat` | POST | Reset a session |
| `/sessions` | GET | List all SDK sessions (shared pool with CLI) |
| `/sessions/:id/messages` | GET | Read messages from an SDK session |
| `/models`, `/commands` | GET | Available models / slash commands |
| `/usage?days=30` | GET | Token + cost summary |
| `/schedule`, `/schedule/:id/:action` | GET/POST | Cron management (run / pause / resume) |
| `/ops/stream`, `/ops/recent` | GET | Real-time agent activity (SSE / snapshot) |

**Telegram commands:** `/start`, `/chatid`, `/newchat`, `/forget`, `/memory`, `/voice`, `/schedule`.

**Voice pipeline:** Telegram voice note (`.oga`) → renamed `.ogg` → Groq Whisper transcription → Claude → (optional) ElevenLabs MP3 voice reply.

### 3. Finance OS — Personal Finance + AI CFO

Standalone finance tracker (Spanish-first UI, `es-MX`). No Agent Server required.

**Pages:** `/` (dashboard: KPIs, trends, category distribution, accounts, transactions), `/dashboard` (business health metrics), `/agent` (AI CFO chat), `/finances/recurring` + `/finances/annual` (recurring expenses), `/finances/reports` (monthly reports), `/wizard` (business calculator), `/admin` (categories, agent prompt, settings).

**API routes:**

- `POST /api/agent` — AI CFO with SSE streaming via OpenRouter; loads your custom system prompt, auto-queries live transaction data, supports images (Gemini) and web search; streams structured actions (think / analyze / calculate / recommend / alert)
- `/api/transacciones` — transaction CRUD with daily/weekly/monthly/custom views; validates income / expense / transfer types
- `/api/gastos-mensuales` + `/procesar` — recurring monthly expenses; `procesar` auto-generates due transactions with dedup
- `/api/gastos-anuales` + `/procesar` — annual expenses, same auto-generation
- `GET /api/reportes/meses` — per-month aggregates (income, expenses, balance)

**AI models** (via OpenRouter): Claude Haiku 4.5 (default), Claude Sonnet, Gemini Flash (multimodal).

---

## GBrain — Long-Term Memory Layer

[GBrain](https://github.com/garrytan/gbrain) gives the whole system a **shared, persistent, searchable memory with cited answers**. It complements (and will eventually demote) the Agent Server's short-term SQLite memory:

| | SQLite memory (built-in) | GBrain |
|---|---|---|
| **Role** | Short-term conversational continuity | Long-term knowledge & recall |
| **Storage** | `agent-server/store/agent-server.db` (FTS5) | `~/.gbrain/brain.pglite` (PGLite → Supabase pgvector in Phase 3) |
| **Retrieval** | FTS5 + salience decay | Hybrid search (keyword + vectors), cited answers |
| **Reaches** | Telegram bot only | Every Claude surface via MCP |

### Using it

From **any Claude session** (terminal, Telegram, MC chat) — just ask:
- *"Search the brain for how cron sessions rotate"* → `search` / `query` tools return cited pages
- *"Save this decision to the brain"* → `put_page`

From the **CLI**:

```bash
gbrain search "cron session categories"      # ranked pages
gbrain query "how does voice input work?"    # synthesized answer with citations
echo "fact worth keeping" | gbrain put my-note
gbrain import brain/pages --no-embed         # re-import the version-controlled pages
gbrain stats && gbrain doctor --json         # health
```

Add knowledge by dropping markdown into [brain/pages/](brain/pages/) and re-running the import — it's idempotent. Full setup, teardown, and caveats live in [brain/README.md](brain/README.md).

### Current status & roadmap

Rolled out in three gated phases (plan: [docs/gbrain-setup.md](docs/gbrain-setup.md)):

- ✅ **Phase 1 (done):** local PGLite brain, user-scope MCP registration inherited by all surfaces, keyword search (no embedding keys required), seed pages, verified end-to-end.
- ✅ **Phase 2 (done):** the brain feeds itself — every conversation turn (Telegram + MC chat) is redacted and written to an out-of-repo inbox by [brain.ts](agent-server/src/brain.ts), a debounced deterministic `gbrain import` lands it within ~a minute, and the nightly `brain-dream` scheduler job synthesizes session summaries and runs `gbrain dream` enrichment (no second daemon; `BRAIN_INGEST=off` kill switch). Finance-report and task-digest streams have their schema contract defined and activate once Supabase is configured.
- 🟡 **Phase 3 (code done, migration pending):** SQLite memory demoted behind `MEMORY_MODE=hybrid|legacy` (hybrid = recent turns from SQLite + long-term recall from brain search, with silent fallback), read-only **Brain page** in Mission Control (`/brain`, owner-only, proxied through the Agent Server with the existing gateway auth). Remaining: migrate the brain database from local PGLite to the shared Supabase Postgres (pgvector) — blocked on the Supabase project being created.

**Security posture:** brain retrievals enter sessions only as MCP tool results; anything the system itself injects into prompts passes through the existing external-data wrapping ([security.ts](agent-server/src/security.ts) `wrapMemoryContext`, scheduler `SECURITY_PREAMBLE`).

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 16 (App Router, Turbopack), React 19, TypeScript 5 |
| Styling | Tailwind CSS (v4 in Mission Control, v3.4 in Finance OS) |
| State | Zustand |
| Validation | Zod |
| Database | Supabase (PostgreSQL + Auth + RLS) · SQLite via better-sqlite3 (Agent Server, WAL mode) |
| AI agent | `@anthropic-ai/claude-agent-sdk` (spawns the real Claude Code CLI) |
| AI CFO | Vercel AI SDK (`ai`, `@ai-sdk/react`) + `@openrouter/ai-sdk-provider` |
| Telegram bot | grammY |
| Voice | Groq Whisper `whisper-large-v3` (STT) · ElevenLabs `eleven_flash_v2_5` (TTS) |
| Memory search | SQLite FTS5 full-text search with salience decay |
| Long-term memory | GBrain (Bun + PGLite/pgvector, hybrid search, MCP) |
| Scheduling | cron-parser + 60s poll loop |
| Drag & drop | dnd-kit |
| Whiteboard | Excalidraw + mermaid-to-excalidraw |
| Charts | Recharts (Mission Control) · Chart.js + react-chartjs-2 (Finance OS) |
| Markdown | react-markdown, remark-gfm, rehype-highlight, mermaid |
| Push | Web Push API + VAPID (`web-push`), service worker |
| Logging | pino + pino-pretty |
| Deploy | Vercel (web apps, auto-deploy on push to `main`) · your machine (Agent Server) |

**Supabase tables** — Mission Control: `profiles`, `agents`, `tasks`, `task_assignees`, `task_labels`, `task_relations`, `labels`, `documents`, `messages`, `message_attachments`, `activities`, `notifications`, `chat_sessions`, `chat_messages`, `conversations`, `saved_views`, `push_subscriptions`, `drawings`. Finance OS: `cuentas`, `transacciones`, `gastos_mensuales`, `gastos_anuales`, `profiles`, `allowed_emails`, `user_config`, `agent_sessions`, `agent_actions`. Full SQL schemas live in [docs/SETUP_PROMPT.md](docs/SETUP_PROMPT.md).

---

## Setup

### AI-Assisted Setup (Recommended)

The fastest way. Open Claude Code in this directory and let it set you up:

```bash
# 1. Clone the repo
git clone https://github.com/YOUR_USERNAME/business-os.git
cd business-os

# 2. Open Claude Code
claude

# 3. Point it at the setup prompt
cat docs/SETUP_PROMPT.md
# Then tell Claude: "Set me up"
```

Claude walks you through everything: choosing components, creating your Supabase tables, configuring API keys, setting up the Telegram bot, installing the background service, and personalizing your AI assistant. Usually under 15 minutes.

### Prerequisites

- Node.js 20+
- A [Supabase](https://supabase.com) project (free tier works)
- [Claude Code CLI](https://docs.anthropic.com/en/docs/claude-code) installed and logged in (for Agent Server)
- A Telegram account (for Agent Server — 2 minutes via [@BotFather](https://t.me/BotFather))

### Manual Setup

#### 1. Mission Control

```bash
cd Mission-Control
cp .env.example .env.local   # edit with your Supabase credentials
npm install && npm run dev
```

Create the database tables with the SQL from `docs/SETUP_PROMPT.md` (Section 3A) in the [Supabase SQL Editor](https://supabase.com/dashboard).

| Variable | Required | Description |
|----------|----------|-------------|
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Supabase anon/public key |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Service role key (keep secret) |
| `ALLOWED_EMAILS` | Yes | Comma-separated emails allowed to log in |
| `AGENT_URL` | No | Agent Server URL (default `http://localhost:3099`) |
| `OPENCLAW_GATEWAY_TOKEN` | No | Shared secret for Agent Server communication |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_EMAIL` | No | Web Push notifications |
| `NEXT_PUBLIC_SITE_URL` | No | Public site URL |

#### 2. Agent Server

```bash
cd agent-server
cp .env.example .env   # edit with your Telegram bot token
npm install && npm run dev
```

| Variable | Required | Description |
|----------|----------|-------------|
| `TELEGRAM_BOT_TOKEN` | Yes | From [@BotFather](https://t.me/BotFather) |
| `ALLOWED_CHAT_ID` | Yes | Your Telegram chat ID (send `/chatid` to the bot) |
| `OPENCLAW_GATEWAY_TOKEN` | Yes* | Bearer token for the HTTP API (*required for Mission Control integration) |
| `GROQ_API_KEY` | No | Voice transcription ([free at Groq](https://console.groq.com)) |
| `ELEVENLABS_API_KEY` / `ELEVENLABS_VOICE_ID` | No | Voice replies ([free tier](https://elevenlabs.io)) |
| `MISSION_CONTROL_URL` / `MISSION_CONTROL_TOKEN` | No | Webhooks to Mission Control (token must match `OPENCLAW_GATEWAY_TOKEN`) |
| `MC_SERVER_PORT` | No | HTTP API port (default 3099) |
| `SCHEDULER_TZ` | No | Cron timezone (default UTC) |
| `OPENROUTER_API_KEY` | No | AI image generation (Gemini via OpenRouter) |
| `GOG_KEYRING_PASSWORD` / `GOG_ENABLE_COMMANDS` | No | Google Workspace (gog CLI) |
| `BRAIN_INGEST` | No | Set `off` to disable GBrain conversation ingestion |
| `BRAIN_INBOX_DIR` / `BRAIN_GBRAIN_BIN` | No | Override brain inbox location / gbrain binary path |

**Run as a background service** (starts on boot, auto-restarts):

```bash
# macOS: launchd plist — see docs/SETUP_PROMPT.md Section 8
# Linux: systemd user service — see docs/SETUP_PROMPT.md Section 8

# Windows
npm install -g pm2
npm run build
pm2 start dist/index.js --name agent-server && pm2 save && pm2 startup
```

#### 3. Finance OS

```bash
cd finance-os
cp .env.example .env.local   # edit with your Supabase credentials
npm install && npm run dev
```

Create the tables with the SQL from `docs/SETUP_PROMPT.md` (Section 3B).

| Variable | Required | Description |
|----------|----------|-------------|
| `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Supabase project (can share with Mission Control) |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Service role key |
| `OPENROUTER_API_KEY` | No | AI CFO agent ([openrouter.ai](https://openrouter.ai)) |

### Components at a Glance

| | Mission Control | Agent Server | Finance OS |
|---|---|---|---|
| **What** | Web dashboard | AI agent on your machine | Finance tracker |
| **Stack** | Next.js 16, Supabase, Zustand | Claude Agent SDK, grammY, SQLite | Next.js 16, Supabase, Vercel AI SDK |
| **Interface** | Browser / PWA | Telegram / HTTP API | Browser |
| **Database** | Supabase (PostgreSQL) | SQLite (local) | Supabase (PostgreSQL) |
| **Deploy** | Vercel | Your machine | Vercel |
| **Standalone** | Yes | Yes | Yes |

---

## Usage

### Key commands

```bash
# Agent Server
cd agent-server && npm run dev                  # development
cd agent-server && npm run build && npm start   # production daemon
cd agent-server && npm run status               # health check (process, DB, env, service)
cd agent-server && npm test                     # vitest
cd agent-server && npm run typecheck

# Mission Control / Finance OS
npm run dev       # dev server (Turbopack)
npm run build     # production build — ALWAYS run before pushing
npm run lint
```

### Cron jobs

Manage from the Mission Control `/cron` page, from Telegram (`/schedule`), or the CLI:

```bash
cd agent-server
npx tsx src/schedule-cli.ts list
npx tsx src/schedule-cli.ts create "Your daily briefing prompt" "0 9 * * *" YOUR_CHAT_ID
npx tsx src/schedule-cli.ts run <id>       # trigger now
npx tsx src/schedule-cli.ts pause <id>
npx tsx src/schedule-cli.ts resume <id>
npx tsx src/schedule-cli.ts delete <id>
```

Two example tasks ship by default: `daily-summary` (9 AM daily) and `system-health` (Mondays 2 AM).

### Resume any conversation anywhere

```bash
# Started a chat in Mission Control? Continue it in the terminal:
claude --resume
# Started in the terminal? It shows up in the MC sidebar with a CLI badge.
```

### Deploy

All web projects deploy automatically via GitHub → Vercel on push to `main`. Never deploy manually. Always `npm run build` locally before pushing.

---

## Customization

**Personalize your AI:** edit [CLAUDE.md](CLAUDE.md) in the root. It's the system prompt for your assistant across all components — includes golden rules, historical errors log, and credentials sections.

**Bundled Claude Code skills** (`.claude/skills/`, auto-available):

| Skill | What it does |
|-------|-------------|
| `skill-creator` | Anthropic's official framework for creating, testing, and iterating on skills |
| `excalidraw-diagram` | Generate Excalidraw diagrams as JSON and render to PNG |
| `google-workspace` | Gmail + Calendar management via gog CLI |
| `supabase-mission-control` | Direct Supabase database operations for Mission Control |
| `image-generation` | AI image generation (OpenRouter + Gemini) with Draw canvas injection |

**PRP system:** use `.claude/PRPs/prp-base.md` as a template for Product Requirements Proposals — structured feature blueprints that define WHAT to build before writing code.

**Development methodology:** `.claude/prompts/bucle-agentico-blueprint.md` documents the Blueprint methodology — a phase-based approach for complex implementations with just-in-time context mapping.

**Add cron categories:** map new job IDs to categories in `agent-server/src/scheduler.ts` (`CRON_CATEGORY`) so related jobs share weekly context.

**Customize finance accounts:** edit `finance-os/src/features/finances/types/index.ts` (the `CUENTAS` array) and the seed data in your Supabase `cuentas` table. The AI CFO's system prompt is editable per-user from the `/admin` page.

---

## Security

- **Input validation** with Zod schemas on all API routes
- **Prompt-injection defense** — external data (memories, downloads, cron results) is wrapped in display-only markers with a security preamble; suspicious input patterns are logged
- **SSRF protection** — URL downloads block file/ftp/data schemes, private IPs, and localhost; 20 MB size cap
- **Secret redaction** — token-like strings are scrubbed from agent output
- **Localhost-only agent API** — binds to `127.0.0.1`, timing-safe bearer token comparison, CORS-restricted origin
- **Telegram allowlist** — the bot rejects every chat ID except `ALLOWED_CHAT_ID`
- **Email allowlist** for dashboard auth (`ALLOWED_EMAILS`) enforced in middleware
- **Row Level Security (RLS)** on all Supabase tables
- **Ops logging** via the activities table and ops event bus for audit trails

A note on `bypassPermissions`: the Agent Server runs Claude with tool-use confirmations disabled (a bot can't answer terminal prompts). This is safe in its intended setup — your personal machine, locked to your own Telegram chat ID — but don't expose the agent to untrusted users.

---

## Repository Structure

```
business-os/
├── CLAUDE.md                         # AI system prompt (personalize this)
├── docs/
│   ├── USER_MANUAL.md                # How to use everything — chapters, recipes, diagrams
│   ├── SETUP_PROMPT.md               # Complete setup guide + SQL schemas + knowledge base
│   └── gbrain-setup.md               # GBrain integration plan (3 phases)
├── .claude/
│   ├── prompts/                      # Blueprint development methodology
│   ├── PRPs/                         # Product Requirements Proposal templates
│   └── skills/                       # Claude Code skills (see Customization)
├── Mission-Control/                  # Web dashboard (Next.js 16, PWA, Vercel)
│   ├── src/app/(auth)/               # Login, signup, password flows
│   ├── src/app/(main)/               # Board, chat, activity, cron, calendar, draw, ops
│   ├── src/app/api/                  # Chat proxy, cron, push, webhooks
│   ├── src/features/                 # Feature-first modules (tasks, chat, draw, …)
│   └── public/                       # PWA manifest, service worker, icons
├── agent-server/                     # AI agent daemon (Claude Agent SDK)
│   ├── src/                          # Bot, server, scheduler, memory, voice, security
│   ├── scripts/                      # status, generate-image, notify, backups
│   └── store/                        # SQLite DB (created at runtime, gitignored)
├── brain/                            # GBrain memory layer workspace
│   ├── README.md                     # Setup, usage, teardown
│   └── pages/                        # Version-controlled knowledge pages (gbrain import)
└── finance-os/                       # Finance tracker (Next.js 16, Vercel)
    ├── src/app/                      # Dashboard, agent, finances, wizard, admin
    └── src/features/                 # auth, finances, agent, calculator, admin
```

---

## License

MIT
