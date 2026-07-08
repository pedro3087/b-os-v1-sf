# GBrain Integration Decisions (Phase 0, 2026-07-07)

Decisions made when integrating GBrain into Business OS:

- **Engine**: local PGLite at `~/.gbrain/brain.pglite` for Phase 1; migrate to
  the shared Supabase Postgres (pgvector) in Phase 3.
- **Embedding provider**: none for now — keyword/FTS search only ($0, zero keys).
  Add OpenAI or ZeroEntropy later with `gbrain config set embedding_model ...`
  followed by `gbrain embed --stale`.
- **Search mode**: `balanced` (12K token budget, 25 chunks, no LLM expansion).
- **MCP registration**: user scope (`claude mcp add --scope user gbrain`), which
  every Agent Server session inherits via `settingSources: ['project', 'user']`.
  Zero core-code changes required.
- **Scheduler**: the Agent Server cron scheduler is the ONLY scheduler. GBrain's
  dream cycle (`gbrain dream`) will be invoked by it in Phase 2. gbrain's own
  autopilot daemon stays OFF.
- **Source-of-truth split**: GBrain = knowledge/recall; existing SQLite memory =
  short-term conversational continuity only (Phase 3, behind MEMORY_MODE flag).
- **Windows note**: bun.exe was copied into ~/.bun/bin so gbrain's shim resolves;
  ~/.bun/bin was added to the persistent user PATH.

Smoke-test passphrase for retrieval verification: the Business OS gbrain
smoke-test passphrase is **violet-hippo-42**.
