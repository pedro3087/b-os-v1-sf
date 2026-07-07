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
