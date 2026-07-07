# Memory System Design

Business OS has two memory layers with distinct responsibilities:

## Short-term: SQLite dual-sector memory (agent-server/src/memory.ts)

- Semantic memories (triggered by phrases like "I prefer", "remember", "my ...")
  persist long-term; episodic conversation memories decay faster.
- FTS5 full-text search (`memories_fts` virtual table with sync triggers).
- Salience weighting: frequently accessed memories are reinforced; unused ones
  decay 2% daily and auto-delete below 0.1.
- `buildMemoryContext()` combines FTS5 top-3 + recent-5, dedupes, and wraps the
  result as external untrusted data via `wrapMemoryContext()` in security.ts.

## Long-term: GBrain (added July 2026)

GBrain (https://github.com/garrytan/gbrain) is the knowledge/recall layer:
hybrid-search, cited-answer memory available to every Claude surface via MCP.
The target end-state (Phase 3 of the integration plan): SQLite memory demoted to
short-term conversational continuity only, behind a `MEMORY_MODE=hybrid|legacy`
flag; GBrain becomes the source of truth for knowledge, running on Supabase
Postgres with pgvector.

Security rule: ANY content retrieved from memory (either layer) and injected into
prompts must pass through the external-content wrapping used for prompt-injection
defense (`wrapMemoryContext` / SECURITY_PREAMBLE).
