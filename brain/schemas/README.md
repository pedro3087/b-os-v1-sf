# Brain Page Schemas

Page kinds used by Business OS ingestion, expressed as markdown frontmatter
conventions (gbrain indexes frontmatter; the `type` field feeds its typed-page
mechanics). Version-controlled here so every adapter and cron prompt agrees on
one contract.

## Common frontmatter

```yaml
---
title: <human title>
type: <note | session-summary | finance-report | task-digest>
source: <telegram | web | cron | finance-os | mission-control>
date: <YYYY-MM-DD>
tags: [business-os, <stream>]
---
```

## Kinds

### `note` — conversation turns (Telegram / Mission Control chat)

Written automatically by `agent-server/src/brain.ts` on every non-trivial
conversation turn (same trigger as the SQLite memory). Body: the user message
and the assistant reply, secrets redacted, truncated to 2,000 chars per side.
Slug: `note-<source>-<YYYY-MM-DD>-<content-hash>` — replaying the same turn
produces the same file, so re-imports are no-ops (idempotent).

### `session-summary` — one page per working session

Synthesized nightly by the `brain-dream` cron job: it reads the previous day's
`note` pages and writes one summary page per session/day with decisions,
open loops, and follow-ups. LLM work belongs in the nightly job, not the
request path.

### `finance-report` — monthly finance snapshot

Monthly digest of income / expenses / balance per account. Produced by a cron
job that queries the Finance OS Supabase tables (enable after the base setup
is complete — see brain/README.md).

### `task-digest` — completed kanban work

Digest of tasks moved to `done` in Mission Control, with labels and outcomes.
Same enablement condition as finance-report.

## Where pages live

- `~/.gbrain/inbox/business-os/` — adapter-written pages awaiting import.
  Deliberately OUTSIDE the repo: transcripts must never risk being committed,
  and `gbrain import` honors `.gitignore` (an ignored in-repo inbox would be
  silently skipped). Override with `BRAIN_INBOX_DIR`.
- `brain/pages/` — curated, version-controlled knowledge pages
- The brain database itself (`~/.gbrain/brain.pglite`) is the indexed store;
  `gbrain import` is idempotent on content.
