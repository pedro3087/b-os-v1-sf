# Business OS — User Manual

Your AI-powered operating system for running a business (or a life). This manual explains how to **use** the system day to day — what each surface does, how they work together, and concrete recipes for getting value out of it.

> Setting it up for the first time? That's a different document: [SETUP_PROMPT.md](SETUP_PROMPT.md) (or just open Claude Code in the repo and say "Set me up"). This manual assumes the system is installed.

---

## Contents

1. [The 30-Second Mental Model](#chapter-1--the-30-second-mental-model)
2. [Your Four Ways In](#chapter-2--your-four-ways-in)
3. [Mission Control — The Dashboard](#chapter-3--mission-control--the-dashboard)
4. [The Telegram Bot — Your AI in Your Pocket](#chapter-4--the-telegram-bot--your-ai-in-your-pocket)
5. [The Terminal — Claude Code CLI](#chapter-5--the-terminal--claude-code-cli)
6. [Memory — How Your Assistant Learns You](#chapter-6--memory--how-your-assistant-learns-you)
7. [Automation — Scheduled Jobs](#chapter-7--automation--scheduled-jobs)
8. [Finance OS — Money In, Money Out, Insight Back](#chapter-8--finance-os--money-in-money-out-insight-back)
9. [Use-Case Recipes](#chapter-9--use-case-recipes)
10. [Administration & Troubleshooting](#chapter-10--administration--troubleshooting)
11. [Security Model](#chapter-11--security-model)
12. [Appendix — Command Reference](#appendix--command-reference)

---

## Chapter 1 — The 30-Second Mental Model

There is **one AI agent** (Claude, running on your machine with full tool access) and **many doors** to reach it. Everything else is infrastructure around that idea.

```mermaid
flowchart TD
    YOU["👤 You"]
    YOU -->|"phone / browser"| MC["🖥️ Mission Control<br/>dashboard PWA"]
    YOU -->|"Telegram app"| TG["✈️ Telegram bot"]
    YOU -->|"terminal"| CLI["⌨️ Claude Code CLI"]
    YOU -->|"browser"| FIN["💰 Finance OS"]

    MC --> AGENT["🤖 The Agent<br/>(Claude Code on your machine)<br/>files · shell · web · skills · MCP tools"]
    TG --> AGENT
    CLI --> AGENT

    AGENT <--> MEM["🧠 Memory<br/>short-term (SQLite)<br/>long-term (GBrain)"]
    AGENT <--> SB[("Supabase<br/>tasks · chats · activity")]
    CRON["⏰ Scheduler"] --> AGENT
    FIN --> SB
    FIN --> CFO["AI CFO<br/>(OpenRouter)"]
```

Key properties that make this different from a chatbot:

- **It's the real Claude Code.** The agent spawns the same `claude` process you use in a terminal — with your files, shell, skills, and MCP tools. Ask it to *do* things, not just answer things.
- **One conversation, any door.** Sessions are shared: start a chat on your phone, continue it in your terminal with `claude --resume`, and vice versa.
- **It remembers.** Two memory layers (Chapter 6) mean facts you mention today shape answers next month.
- **It acts on a schedule.** Cron jobs run the agent autonomously — briefings arrive, health checks run, the memory enriches itself overnight (Chapter 7).

---

## Chapter 2 — Your Four Ways In

| Door | Best for | Where |
|---|---|---|
| **Mission Control** | Visual work: task board, reading long AI answers, monitoring, drawing, cron management | Browser / installed PWA |
| **Telegram bot** | Speed and mobility: quick questions, voice notes, photos, commanding the agent from anywhere | Telegram app |
| **Claude Code CLI** | Deep work: coding sessions, long agentic tasks, full tool visibility | Terminal |
| **Finance OS** | Money: logging transactions, reports, asking the AI CFO | Browser |

They are not silos. A task created by the agent from a Telegram conversation appears on the Mission Control board; a chat begun in Mission Control shows up in your terminal's session list.

---

## Chapter 3 — Mission Control — The Dashboard

### 3.1 Installing it on your phone

Mission Control is a PWA. In your mobile browser: **Share → Add to Home Screen** (iOS) or the install prompt (Android). You get an app icon, standalone window, offline fallback, and push notifications.

### 3.2 The pages

| Page | What you do there |
|---|---|
| **Board** (`/`) | Kanban of tasks: drag between Inbox → Assigned → In Progress → Review → Done. Labels, priorities, assignees, due dates, sub-tasks, saved filter views, batch actions, templates. |
| **Chat** (`/chat`) | Talk to the agent. Streaming answers, model picker, slash commands, voice input, image attachments, collapsible "thinking" blocks, token/cost badges. Sessions in the sidebar — including terminal sessions (CLI badge). |
| **Ops** (`/ops`) | Live feed of what the agent is doing *right now*: every tool call, session start, cron run, error — streamed in real time. |
| **Activity** (`/activity`) | Historical feed: status changes, conversations, webhook events. |
| **Brain** (`/brain`) | Search the long-term knowledge base. Results are cited (page slug + relevance score). Read-only. |
| **Cron** (`/cron`) | See scheduled jobs, run one now, pause/resume. |
| **Calendar** (`/calendar`) | Calendar view of events. |
| **Draw** (`/draw`) | Excalidraw whiteboards with an AI chat panel per drawing; Mermaid text converts to editable diagrams; AI-generated images can be injected onto the canvas. |
| **Settings / Profile / Team** | Account, preferences, team member views. |

### 3.3 What happens when you send a chat message

```mermaid
sequenceDiagram
    participant You
    participant MC as Mission Control
    participant AS as Agent Server (:3099)
    participant CL as Claude (SDK session)

    You->>MC: type message (or voice / image)
    MC->>AS: POST /chat/stream (Bearer token)
    AS->>CL: spawn/resume session
    loop streaming
        CL-->>AS: text deltas · tool calls
        AS-->>MC: SSE events
        MC-->>You: live rendering
    end
    CL->>AS: final result
    AS-->>MC: done (+ webhook → activity feed)
    AS-->>You: 🔔 push notification (even if app is closed)
    Note over AS: turn saved to memory + brain inbox
```

Practical implications:

- **You can close the app.** Fire a long task from your phone, background it — a push notification arrives when the agent finishes.
- **Interrupt anytime** — the stop button gracefully interrupts the running query.
- **Each chat session is isolated context.** New session = clean slate. The sidebar keeps history.
- **Slash commands work**: `/model <name>` switches models, `/status` shows session state, `/compact` compresses a long conversation, `/newchat` resets.

### 3.4 The Draw workspace

Ask the chat panel inside a drawing to "diagram this architecture" — Mermaid output converts into editable Excalidraw shapes. Drawings persist to the database and are listed at `/draw`.

---

## Chapter 4 — The Telegram Bot — Your AI in Your Pocket

The bot is your fastest door. It accepts **text, voice notes, photos, and documents**, and it's locked to your chat ID — nobody else can use it.

### 4.1 Commands

| Command | Effect |
|---|---|
| `/start` | Greeting + capability summary |
| `/chatid` | Shows your chat ID (used once during setup) |
| `/newchat` | Fresh conversation (new session, context cleared) |
| `/memory` | Shows what the assistant remembers about you |
| `/forget` | Clears stored memories for this chat |
| `/voice` | Toggle spoken replies on/off |
| `/schedule` | List scheduled jobs |

### 4.2 Voice conversations

```mermaid
flowchart LR
    A["🎤 voice note"] --> B["Groq Whisper<br/>speech → text"]
    B --> C["🤖 Agent<br/>(full tools + memory)"]
    C --> D{"voice replies on?"}
    D -->|yes| E["ElevenLabs<br/>text → speech"] --> F["🔊 voice reply"]
    D -->|no| G["💬 text reply"]
```

Send a voice note like you'd leave a voicemail: *"Remind me what we decided about the pricing page, and draft three follow-up options."* The transcript goes through the same agent with the same memory — voice is just another input.

### 4.3 Photos and documents

Send a photo ("what's wrong with this error screen?") or a document ("summarize this contract") — the agent receives the file and can analyze it with its tools.

### 4.4 Things people forget the bot can do

Because it's real Claude Code on your machine, you can ask it to: read/edit files in the repo, run shell commands, check your email/calendar (via the `google-workspace` skill), query your Supabase data, generate images, create tasks on the board, search the brain, schedule new cron jobs.

---

## Chapter 5 — The Terminal — Claude Code CLI

Open a terminal in the repo and run `claude`. You get the same agent, same memory tools, same skills — with maximum visibility and control.

**The superpower: shared sessions.** The Agent Server and the CLI use the same session pool (`~/.claude/projects/<encoded-cwd>/*.jsonl`):

```bash
claude --resume        # pick any conversation — including ones started in
                       # Mission Control or by cron jobs — and continue it
```

Mission Control's chat sidebar shows terminal sessions with a **CLI badge**; the flow works in both directions.

**Brain access from the terminal** — both as MCP tools inside a session (`search`, `query`, `put_page`, …) and as a CLI:

```bash
gbrain search "pricing decision"      # cited keyword search
gbrain query "how does the scheduler avoid double-runs?"
echo "We chose Vercel for hosting because ..." | gbrain put hosting-decision
```

---

## Chapter 6 — Memory — How Your Assistant Learns You

Two layers with different jobs:

```mermaid
flowchart TD
    subgraph ST["Short-term — SQLite (continuity)"]
        A["Recent conversation turns<br/>salience decays 2%/day<br/>auto-deletes below threshold"]
    end
    subgraph LT["Long-term — GBrain (knowledge)"]
        B["Indexed pages: cited, searchable<br/>curated pages + auto-ingested notes<br/>+ nightly session summaries"]
    end

    TURN["Every conversation turn"] --> A
    TURN -->|"redacted, deduplicated"| INBOX["inbox file"] -->|"~60s later"| B
    PAGES["brain/pages/*.md<br/>(curated, version-controlled)"] --> B
    NIGHT["3 AM: brain-dream job<br/>summaries + enrichment"] --> B

    A -->|"last 5 turns"| CTX["context injected<br/>into your next message"]
    B -->|"top 3 relevant, cited"| CTX
```

### 6.1 What happens automatically

- Every meaningful conversation turn (Telegram or dashboard chat) is saved to short-term memory **and** mirrored — secrets redacted — into the brain within about a minute.
- Overnight, the `brain-dream` job writes a **session summary** page for busy days and runs GBrain's enrichment cycle (entity extraction, link building, consolidation).
- When you send a message, the agent silently receives your recent turns plus the most relevant brain pages — labeled as untrusted external data, cited by source.

### 6.2 What you can do deliberately

| Action | How |
|---|---|
| Teach it a durable fact | Just say it: "Remember: my margin target is 35%." (semantic memories persist) — or, stronger: ask it to "save this to the brain" |
| Curate knowledge by hand | Drop a markdown file in `brain/pages/`, run `gbrain import brain/pages --no-embed` |
| Look something up | Ask any surface "search the brain for X", use the **Brain page** in Mission Control, or `gbrain search` in a terminal |
| See short-term memory | Telegram `/memory` |
| Wipe short-term memory | Telegram `/forget` |
| Turn off auto-ingestion | `BRAIN_INGEST=off` in `agent-server/.env` |
| Roll back to old memory behavior | `MEMORY_MODE=legacy` in `agent-server/.env` |

### 6.3 Upgrading recall quality

Out of the box the brain uses keyword search ($0, no API keys). For semantic search ("find things *about* pricing even if the word pricing isn't used"), add one embedding key and re-embed — see [brain/README.md](../brain/README.md).

---

## Chapter 7 — Automation — Scheduled Jobs

The scheduler polls every 60 seconds and runs due jobs **as full agent sessions** — a cron job can do anything you can ask for in chat.

### 7.1 The jobs that ship by default

| Job | When | What it does |
|---|---|---|
| `daily-summary` | 9:00 AM daily | Briefing: pending tasks, metrics, recommended priorities → delivered to Telegram + dashboard |
| `system-health` | Mondays 2 AM | Dependency/db/log check with status report |
| `brain-dream` | 3:00 AM daily | Memory maintenance: import stragglers, write session summaries, run GBrain's enrichment cycle |

### 7.2 Context that compounds

Jobs are grouped into **categories** that share one session per week (`cron-reports`, `cron-maintenance`, `cron-brain`) — so Tuesday's briefing knows what Monday's said, without sessions growing forever.

### 7.3 Managing jobs

From the dashboard (`/cron`: run now / pause / resume), from Telegram (`/schedule`), or the CLI:

```bash
cd agent-server
npx tsx src/schedule-cli.ts list
npx tsx src/schedule-cli.ts create "Every Friday, summarize the week's completed tasks and draft a weekly review" "0 17 * * 5" YOUR_CHAT_ID
npx tsx src/schedule-cli.ts run daily-summary     # trigger immediately
npx tsx src/schedule-cli.ts pause <id> / resume <id> / delete <id>
```

Cron format: `minute hour day-of-month month day-of-week` (e.g. `0 9 * * *` = daily 9 AM). Timezone: `SCHEDULER_TZ` in `.env`.

### 7.4 Ideas for jobs worth creating

- *"Each morning, check my calendar and email, and give me a 5-line brief with anything that needs a reply."*
- *"Every 1st of the month, pull last month's numbers from Finance OS and write a `finance-report` page to the brain."*
- *"Every Sunday night, review the board and propose this week's top 3 priorities."*

---

## Chapter 8 — Finance OS — Money In, Money Out, Insight Back

A standalone app (it doesn't need the Agent Server) for personal/small-business finances.

```mermaid
flowchart LR
    T["💳 Transactions<br/>income · expense · transfer"] --> DB[("Supabase")]
    R["🔁 Recurring expenses<br/>monthly + annual"] -->|"auto-generates<br/>due transactions"| DB
    DB --> DASH["📊 Dashboard<br/>KPIs · trends · categories"]
    DB --> REP["📅 Monthly reports"]
    DB -->|"live data"| CFO["🤖 AI CFO<br/>analyze · calculate<br/>recommend · alert"]
    W["🧮 Calculator wizard"] --> HS["Business health score<br/>survival · growth · efficiency"]
```

### 8.1 Daily use

- **Log transactions** on the main page: type (income/expense/transfer), amount, category, account. Transfers require a distinct destination account.
- **Recurring costs** (`/finances/recurring`, `/finances/annual`): register subscriptions and annual services once with their billing day; the *procesar* action generates the due transactions automatically, without duplicates.
- **Reports** (`/finances/reports`): per-month income/expense/balance aggregates.

### 8.2 The AI CFO (`/agent`)

Ask questions against your **live data** — it queries your actual transactions before answering:

- *"How did my spending on software change over the last 3 months?"*
- *"What's my burn rate and how many months of runway do I have?"*
- *"Which category should I cut first if I need to reduce 15%?"*

It streams structured output (thinking → analysis → calculations → recommendations → alerts), supports image input and web search, and its system prompt is editable in `/admin` — teach it your business context once and every answer improves.

### 8.3 The health calculator (`/wizard`)

A guided wizard (industry → operations → financials → growth) computing three tiers of metrics — survival (net margin, break-even, runway), growth (retention, CAC, LTV, LTV:CAC), efficiency (revenue per employee, labor ratio) — benchmarked by industry into one health score at `/dashboard`.

---

## Chapter 9 — Use-Case Recipes

Concrete plays, end to end.

### Recipe 1 — The morning brief
**Setup once:** keep `daily-summary` active (edit its prompt to mention your priorities — via the agent: *"update my daily-summary cron to also check my calendar"*).
**Every day:** at 9 AM a briefing lands in Telegram. Reply to it conversationally — "move item 2 to the board as a task" — and it happens.

### Recipe 2 — Capture an idea before it evaporates
Driving, walking, in line: send a **voice note** to the bot. *"Idea: bundle onboarding as a paid pilot, three seats, two weeks."* The transcript is answered, stored in memory, and mirrored into the brain — three weeks later, *"search the brain for the paid pilot idea"* retrieves it, cited.

### Recipe 3 — Delegate real work from your phone
In Mission Control chat or Telegram: *"Rename the pricing tier 'Pro' to 'Studio' across the marketing site, run the build, and tell me when it's done."* Fire and close the app — the push notification tells you when it's finished. Review the diff later in the terminal (`claude --resume`, same session).

### Recipe 4 — Monthly money review (15 minutes)
1. Finance OS → *procesar* on recurring/annual pages (generates the month's fixed costs).
2. Skim `/finances/reports` for the month.
3. Ask the AI CFO: *"Compare this month to the previous two. What changed, and what one action do you recommend?"*
4. Tell your assistant: *"Save this month's takeaways to the brain."*

### Recipe 5 — Think on a whiteboard, with help
`/draw` → new drawing → ask its chat panel: *"Map the customer journey from ad click to first invoice as a flowchart."* The Mermaid render becomes editable shapes. Rearrange by hand, then: *"Add a churn-risk branch after onboarding."*

### Recipe 6 — Teach it who you are (one-time, high ROI)
Spend 10 minutes telling it — in any door — your business model, customers, pricing, tools, preferences ("short answers", "always show numbers in tables"). Semantic memory persists these; put the durable ones in the brain (*"save my business context to the brain"*) and in `CLAUDE.md` for maximum effect.

### Recipe 7 — Audit what your agent has been doing
`/ops` shows every tool call live; `/activity` shows history; `/usage` (API) or the chat usage badges show token cost. Cron results are archived per job on the `/cron` page.

### Recipe 8 — The weekly retro that writes itself
Create a Friday 5 PM job: *"Review tasks completed this week on the board, summarize outcomes, flag anything stuck in Review > 3 days, and draft next week's focus."* Weekly category sessions mean each retro remembers the last.

---

## Chapter 10 — Administration & Troubleshooting

### 10.1 Start / stop

```bash
# Agent Server (the daemon behind Telegram + dashboard chat)
cd agent-server && npm run dev            # foreground (development)
npm run build && pm2 start dist/index.js --name agent-server   # Windows service
pm2 status / pm2 logs agent-server / pm2 restart agent-server

# Health check
cd agent-server && npm run status

# Web apps (local dev; production deploys via Vercel on push to main)
cd Mission-Control && npm run dev
cd finance-os && npm run dev
```

### 10.2 The switches that matter

| Switch | File | Effect |
|---|---|---|
| `MEMORY_MODE=legacy` | `agent-server/.env` | Old SQLite-only memory (instant rollback) |
| `BRAIN_INGEST=off` | `agent-server/.env` | Stop mirroring conversations into the brain |
| `SCHEDULER_TZ` | `agent-server/.env` | Cron timezone |
| Remove MCP | `claude mcp remove gbrain -s user` | Detach the brain from all Claude sessions |

### 10.3 Common issues

| Symptom | Likely cause → fix |
|---|---|
| Bot doesn't reply | Agent Server not running → `npm run status`, check `pm2 logs`. Wrong `ALLOWED_CHAT_ID` → send `/chatid`, compare. |
| Dashboard chat says agent offline | Agent Server down, or `OPENCLAW_GATEWAY_TOKEN` mismatch between `Mission-Control/.env.local` and `agent-server/.env`. |
| Brain page: "Agent Server unreachable" | Same as above — the Brain page proxies through the Agent Server. |
| Brain search empty for something you said | Ingestion is debounced (~60s) and skips trivial (<20 char) messages; check `~/.gbrain/inbox/business-os/` for pending files. |
| `mcp__gbrain__*` tools missing in a session | MCP tools load at session start — restart the Claude Code session. |
| Voice note ignored | `GROQ_API_KEY` missing, or voice disabled — check `/voice`. |
| Push notifications not arriving | VAPID keys unset in Mission Control env, or notification permission not granted in the browser/PWA. |
| Cron job didn't fire | Job paused? Wrong `SCHEDULER_TZ`? Check `/cron` page and `pm2 logs`. |
| A long task seems stuck | Watch `/ops` live; interrupt from chat; sessions time out after 10 minutes by default. |

### 10.4 Where your data lives

| Data | Location |
|---|---|
| Conversations (source of truth) | `~/.claude/projects/<encoded-cwd>/*.jsonl` |
| Chat history, tasks, activity, drawings | Supabase (your project) |
| Short-term memory, cron jobs, usage | `agent-server/store/agent-server.db` (SQLite) |
| Long-term memory (brain) | `~/.gbrain/brain.pglite` (→ Supabase pgvector after migration) |
| Curated knowledge pages | `brain/pages/` (in the repo, version-controlled) |
| Finance data | Supabase (`transacciones`, `cuentas`, …) |

---

## Chapter 11 — Security Model

- **Who can get in:** Telegram is locked to your `ALLOWED_CHAT_ID`; the dashboards are locked to an email allowlist; the Brain page is owner-only.
- **Service-to-service:** Mission Control ↔ Agent Server use a shared bearer token (`OPENCLAW_GATEWAY_TOKEN`), compared timing-safely; the Agent Server binds to `127.0.0.1` only.
- **Prompt-injection defense:** everything external — memories, brain retrievals, downloaded content, cron inputs — is wrapped in explicit *"data, not instructions"* markers, and cron prompts carry a security preamble.
- **Secrets:** token-like strings are redacted before anything is saved to memory or the brain; `.env` files are never committed; the Agent Server reads secrets without polluting the environment it passes to subprocesses.
- **Downloads:** URL fetches block private IPs/localhost/file schemes and cap size (SSRF defense).
- **The trade-off to know about:** the agent runs with `bypassPermissions` (it must — nobody is at the terminal to click "approve"). This is safe *because* every door is locked to you. Don't expose the bot or the API to people you don't trust with your machine.

---

## Appendix — Command Reference

### Telegram
`/start` · `/chatid` · `/newchat` · `/memory` · `/forget` · `/voice` · `/schedule`

### Chat slash commands (Mission Control / CLI)
`/model <name>` · `/status` · `/compact` · plus all Claude Code skills available in the repo

### GBrain CLI
```bash
gbrain search "<terms>"            # cited keyword search
gbrain query "<question>"          # synthesized answer with citations
echo "<fact>" | gbrain put <slug>  # save a page
gbrain import brain/pages --no-embed
gbrain stats · gbrain doctor --json
```

### Scheduler CLI
```bash
npx tsx src/schedule-cli.ts list | create | run | pause | resume | delete
```

### Agent Server HTTP API (localhost:3099, bearer-authed)
`POST /chat/stream` · `POST /chat` · `POST /chat/interrupt` · `POST /newchat` · `GET /sessions` · `GET /sessions/:id/messages` · `GET /models` · `GET /commands` · `GET /usage` · `GET /schedule` · `POST /schedule/:id/:action` · `GET /brain/search` · `GET /ops/stream` · `GET /ops/recent`

### Health & service
```bash
cd agent-server && npm run status      # component health check
pm2 status | logs | restart agent-server
gbrain doctor --json                   # brain health
```
