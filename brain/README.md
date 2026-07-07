# Brain — GBrain Memory Layer

[GBrain](https://github.com/garrytan/gbrain) is the long-term memory layer under
Business OS: a Postgres-native knowledge base with hybrid search and cited answers,
available to **every** Claude surface (terminal, Telegram bot, Mission Control chat,
cron jobs) as an MCP server.

## What was installed (Phase 1, 2026-07-07)

| Thing | Where | Notes |
|---|---|---|
| gbrain CLI v0.42.57 | `~/.bun/bin/gbrain.exe` | Installed via `bun install -g github:garrytan/gbrain` |
| bun.exe | `~/.bun/bin/bun.exe` | Copied from the npm-installed bun so gbrain's shim resolves; `~/.bun/bin` added to user PATH |
| Brain database | `~/.gbrain/brain.pglite` | Local PGLite (embedded Postgres), 122 schema migrations applied |
| Config | `~/.gbrain/config.json` | Engine + search settings (mode 0600) |
| MCP registration | `~/.claude.json` (user scope) | `claude mcp add --scope user gbrain -- C:\Users\pedro\.bun\bin\gbrain.exe serve` |
| Seed pages | `brain/pages/*.md` | 7 pages about this repo, imported into the brain |
| Repo trust policy | `~/.gstack/gbrain-repo-policy.json` | `github.com/pedro3087/b-os-v1-sf` → `read-write` |

**Decisions:** no embedding provider yet (keyword/FTS search only, $0);
search mode `balanced`; PGLite locally now, Supabase pgvector in Phase 3.

## Automatic ingestion (Phase 2)

The brain feeds itself — no LLM in the request path (deterministic-collector
pattern from gbrain's own docs):

```
conversation turn (Telegram / MC chat)
   └─ saveConversationTurn()                 [existing choke point, memory.ts]
        └─ ingestConversationTurn()          [brain.ts — secrets redacted, never throws]
             └─ ~/.gbrain/inbox/business-os/<slug>.md   [content-hashed slug = idempotent]
                  └─ debounced `gbrain import --no-embed` (~60s later, child process)
                       └─ page indexed, searchable from every surface

nightly 3 AM (Agent Server scheduler, job `brain-dream`, category cron-brain)
   ├─ gbrain import (catch-up for anything the debounce missed)
   ├─ synthesize session-summary pages from yesterday's notes (LLM work)
   └─ gbrain dream (entity sweep, consolidation, link reconciliation)
```

Properties (unit-tested in `agent-server/test/brain.test.ts`):

- **Idempotent** — replaying the same turn produces the same slug; re-import is a no-op.
- **Failure-isolated** — a dead brain, broken binary, or unwritable inbox is logged
  and swallowed; Telegram/chat flows never notice. Inbox files simply wait.
- **Kill switch** — `BRAIN_INGEST=off` in `agent-server/.env` disables everything.
- **Inbox location** — outside the repo (`~/.gbrain/inbox/business-os/`) on purpose:
  transcripts must never risk being committed, and `gbrain import` honors
  `.gitignore`, so an ignored in-repo inbox would be silently skipped.
  Override with `BRAIN_INBOX_DIR`.

Page kinds and frontmatter contract: [schemas/README.md](schemas/README.md).

**Not yet wired** (need the Supabase base setup finished first): `finance-report`
and `task-digest` streams. Enable by adding cron jobs that query Supabase and
write via `brainInbox()` or `gbrain put` — the schema contract is already defined.

## Why every surface gets the brain

The Agent Server spawns every SDK session with `settingSources: ['project', 'user']`
([agent.ts](../agent-server/src/agent.ts)). User-scope MCP servers live in
`~/.claude.json`, so terminal sessions, Telegram, Mission Control chat, and
cron-spawned sessions all inherit the `mcp__gbrain__*` tools with zero code changes.

> Open Claude Code sessions load MCP tools at session start — restart a session
> to pick up the brain.

## How to use it

### From any Claude session (MCP tools)

Ask naturally — "search the brain for X", "save this to the brain". The tools are
`search`, `query`, `get_page`, `put_page`, `think`, `find_experts`.

### From the CLI

```bash
gbrain search "cron session categories"     # ranked pages (keyword search until embeddings added)
gbrain query "how do cron sessions rotate?" # synthesized, cited answer
echo "content" | gbrain put my-page-slug    # add a page manually
gbrain import brain/pages --no-embed        # (re)import the seed pages
gbrain stats                                # page/link counts
gbrain doctor --json                        # health check
```

### Add a page via markdown

Drop a `.md` file in `brain/pages/` and run `gbrain import brain/pages --no-embed`.
Imports are idempotent (same content → no duplicate).

## Memory modes (Phase 3)

`MEMORY_MODE` in `agent-server/.env` controls how conversation context is built:

- **`hybrid` (default):** SQLite memory is demoted to short-term conversational
  continuity (last 5 turns); long-term recall comes from a GBrain keyword search
  (top 3, 8s timeout, cited by slug). If the brain is unreachable, it silently
  degrades to recent-only — conversations never block on the brain.
- **`legacy`:** the original dual-sector FTS5 behavior, SQLite only. Instant
  rollback: set `MEMORY_MODE=legacy` and restart the agent server.

Both modes wrap injected context in the external-data markers (`security.ts`).
Nothing is deleted from SQLite in either mode.

## Brain page in Mission Control (Phase 3)

`/brain` in the dashboard (owner-only, read-only v1): search box → Agent Server
`GET /brain/search` → cited results (slug + score + excerpt). Works keyword-only
today; the same page benefits automatically once embeddings are enabled.

## Migrating to Supabase (Phase 3 — pending)

The brain currently runs on local PGLite. To promote it to the shared Supabase
Postgres (pgvector), following gbrain's documented path:

```bash
# 1. In Supabase dashboard: Database → Extensions → enable `vector`
# 2. Get the Session Pooler URL (Settings → Database → Connection Pooler → Session)
# 3. Migrate (the PGLite brain stays on disk as a frozen backup):
timeout 180 gbrain migrate --to supabase --url "$GBRAIN_DATABASE_URL"
gbrain doctor --json     # verify against the new engine
```

Rollback: `gbrain migrate --to pglite` — or edit `~/.gbrain/config.json` to
point back at the untouched PGLite directory.

## Cost note

What drives spend: (1) embedding API calls — currently $0 (no provider; keyword
search only); enabling OpenAI/ZeroEntropy costs pennies to a few dollars per
month at personal scale. (2) The nightly `brain-dream` job runs one Claude
session per night (shared weekly via the `cron-brain` category). (3) Supabase
free tier covers the brain database comfortably at personal scale.

## Upgrading to semantic search (later)

Keyword search works today with zero keys. To enable vector/semantic search:

```bash
# add ONE of these to your environment (never commit keys):
#   OPENAI_API_KEY / ZEROENTROPY_API_KEY / VOYAGE_API_KEY
gbrain config set embedding_model openai:text-embedding-3-large   # or zeroentropyai:zembed-1
gbrain embed --stale
```

## Known caveats

- **PGLite is single-writer.** Each Claude session spawns its own `gbrain serve`;
  concurrent heavy writes can contend for the lock. If contention appears, switch
  to one shared HTTP daemon (`gbrain serve --http` + re-register MCP with `-t http`).
  Phase 2 schedules `gbrain dream`/`sync` at night to avoid overlap.
- **`gbrain doctor` warns about `ze_embedding_health`** — expected until an
  embedding key is configured; keyword search is unaffected.
- **Windows:** gbrain is Mac/Linux-first. Everything used here (init, import,
  search, serve, MCP) was verified on this machine; report anything flaky.

## How to turn it all off

```bash
claude mcp remove gbrain -s user      # unregister the MCP server
# optional, destructive: delete the brain database + config
# rm -rf ~/.gbrain
```

Then delete this `brain/` directory. Nothing in the core Agent Server /
Mission Control / Finance OS code depends on gbrain in Phase 1.
