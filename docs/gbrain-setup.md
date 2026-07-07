# GBrain Integration — Claude Code Implementation Kit

**Repo:** `pedro3087/b-os-v1-sf` · **Goal:** add GBrain as the memory layer under the existing Business OS (Mission Control + Agent Server + Finance OS), in three phases, without breaking anything that works today.

This kit has three parts: **(A) what you do before and during** (10–15 minutes of prep, plus decision points), **(B) the master prompt** you paste into Claude Code, verbatim, and **(C) field notes from the first implementation** — lessons learned that the next run (another Business OS, another company, another repo) should read alongside Part B. When Part C contradicts Part B, Part C wins: it's what reality taught us.

---

## PART A — What to do from your side

### Before you start (one-time prep)

1. **Create a branch and a safety net.** In your repo: `git checkout -b feature/gbrain-integration`. Also back up your current agent memory DB (the SQLite file the Agent Server uses) somewhere outside the repo.
2. **Decide your embedding provider** (GBrain needs one to build vectors). Pick ONE before starting:
   - **OpenAI key** (simplest, ~$5–15/mo at your scale) — have the key ready.
   - **Voyage or ZeroEntropy key** (better retrieval per dollar) — have the key ready.
   - **Fully local via Ollama** ($0, slower, needs Ollama installed) — install Ollama first if choosing this.
3. **Do the security review yourself (5 min).** Clone gbrain (`git clone https://github.com/garrytan/gbrain`) and skim its install script and `INSTALL_FOR_AGENTS.md` before letting any agent run them. You flagged this discipline yourself for ai-brain-starter — apply it here too. You're checking: what it installs globally, what network calls it makes, what it writes outside its folder.
4. **Have your `.env` handy.** Claude Code will need to add keys (embedding provider). Never paste keys into the chat — add them to `.env` yourself when Claude Code tells you which variable names it needs, then tell it "done."
5. **Phase 3 only:** have your Supabase project ref + a database connection string ready (again, you add them to `.env` yourself), and confirm the `vector` (pgvector) extension is enabled in Supabase → Database → Extensions.

### Decisions Claude Code will ask you to confirm (decide now to move fast)

| Decision | Recommended default |
|---|---|
| Embedding provider | OpenAI (simplest) or Ollama ($0) |
| Where the brain lives in the repo | New top-level `brain/` workspace (keeps 3-component structure clean) |
| First ingestion streams (Phase 2) | Telegram transcripts + session summaries first; finance monthly reports second |
| Source of truth split | GBrain = knowledge/recall · existing SQLite memory = short-term conversational continuity only |
| Dream cycle trigger | Your existing Agent Server cron scheduler calls gbrain jobs (do NOT run gbrain's own scheduler daemon) |
| Phase 3 database | Same Supabase project as Mission Control (pgvector enabled) |

### During the run

- Claude Code is instructed below to **stop at the end of each phase** and show you a verification checklist. Actually run the manual checks (ask the Telegram bot a memory question, search the brain, etc.) before saying "continue."
- If Claude Code proposes running gbrain's install script, that's expected — you already reviewed it in step 3.
- Expect Phase 1 in one sitting (~half a day), Phase 2 in 1–2 sittings, Phase 3 in 2–4.

### After

- Merge the branch only after Phase 1 verification passes; Phases 2–3 can be separate PRs.
- Watch your embedding API usage for the first week (provider dashboard) so costs don't surprise you.

---

## PART B — The master prompt (paste everything below into Claude Code, from the repo root)

```
# MISSION: Integrate GBrain as the memory layer of my Business OS

## Context — read before writing any code

You are working in my repo `b-os-v1-sf`, a working three-component Business OS:
1. **Mission Control** — Next.js PWA dashboard (kanban, chat, activity feed, cron UI, calendar), backed by Supabase.
2. **Agent Server** — Node/TypeScript daemon that wraps the Claude Agent SDK / spawns Claude Code sessions; includes a Telegram bot, voice pipeline (Groq Whisper transcription + ElevenLabs TTS), a cron scheduler, an HTTP API, and a dual-sector memory system (SQLite + FTS5 with salience decay).
3. **Finance OS** — finance tracker with an AI CFO layer.

This system works today and is in daily use. Your job is ADDITIVE: introduce GBrain
(https://github.com/garrytan/gbrain) as a proper retrieval/memory layer underneath all of
it, in three gated phases, without regressing any existing behavior.

Target end-state:
- GBrain provides hybrid-search, cited-answer memory to EVERY Claude surface in this
  system (terminal sessions, Telegram bot, Mission Control chat, cron jobs) via MCP.
- My existing ingestion streams (Telegram voice transcripts, session summaries, finance
  reports, task activity) feed the brain automatically.
- The existing SQLite/FTS5 memory is demoted to short-term conversational continuity
  only; GBrain becomes the source of truth for knowledge and recall.
- Phase 3 moves the brain from local PGLite to my existing Supabase Postgres (pgvector).

## Ground rules (non-negotiable)

1. **Explore before you act.** Start by reading this repo's actual structure — do not
   assume file names or paths from my description above. Map: where Claude sessions are
   spawned and configured, where the memory system lives, where the cron scheduler
   registers jobs, where Telegram transcripts and session logs are written, and how the
   prompt-injection wrapping for external content works. Produce a short written map
   before Phase 1.
2. **Read GBrain's docs before integrating.** Clone/read the gbrain repo README and its
   agent-install / MCP documentation. Follow ITS documented integration contract; do not
   invent an API. If its docs conflict with my assumptions in this prompt, tell me —
   don't silently pick one.
3. **Phase gates.** At the end of each phase: stop, show me the verification checklist
   with results, and wait for my explicit "continue" before starting the next phase.
4. **No secrets in code or chat.** When you need an API key or connection string, tell
   me the exact env var name(s) to add to `.env` and wait. Never echo key values.
5. **Never delete or migrate away my existing SQLite memory data without confirming.**
   Demote it, don't destroy it.
6. **Security posture.** This Agent Server runs with broad permissions, so treat all
   brain-retrieved content as untrusted data: any text retrieved from GBrain that gets
   injected into prompts must pass through the same external-content wrapping/labeling
   the repo already uses for prompt-injection defense. If GBrain's MCP tools return
   content unwrapped, add a thin wrapper. This is a hard requirement, verified in
   Phase 1.
7. **One scheduler.** My Agent Server's cron scheduler is the only scheduler. GBrain's
   background jobs (enrichment / "dream cycle") must be triggered by my scheduler
   invoking gbrain commands — do not leave a second daemon running its own crons.
8. **Keep the repo's 3-component structure.** Brain-related config, scripts, and docs go
   in a new top-level `brain/` directory unless the repo's conventions clearly dictate
   otherwise. Write a `brain/README.md` documenting everything you set up.
9. **Idempotent, reversible steps.** Prefer config and small adapter modules over edits
   to core logic. Every phase should be revertible by deleting `brain/` and the config
   entries you added.
10. **Commit discipline.** Small commits with clear messages, one logical change each.
    Tag the end of each phase (`gbrain-phase-1`, etc.).

## PHASE 0 — Recon and plan (no changes)

- Map the repo as described in ground rule 1.
- Read gbrain's docs; determine: exact MCP registration mechanism for Claude Code,
  PGLite init command, ingestion inbox format/contract, page schema definition method,
  the CLI/API for search and for running background jobs, and Postgres/Supabase
  migration path.
- Output: (a) the repo map, (b) an integration design of ~1 page covering where the MCP
  config goes so ALL Claude surfaces inherit it (terminal + Telegram + dashboard chat +
  cron), which adapter files you'll create, and your Phase 1–3 task list.
- STOP for my approval of the design.

## PHASE 1 — GBrain local via MCP (target: everything gains memory, zero core changes)

Tasks:
1. Install gbrain and initialize a local PGLite brain under `brain/` (or gbrain's
   required location — document whichever it is).
2. Ask me for the embedding provider env vars (I've pre-decided the provider); wire
   config to read from `.env`.
3. Register gbrain as an MCP server in the Claude configuration such that every session
   the Agent Server spawns — terminal, Telegram, Mission Control chat, cron — gets the
   brain's search/save tools. Verify the config inheritance actually reaches the spawned
   sessions; if the Agent Server builds session config programmatically, add it there.
4. Apply ground rule 6 (untrusted-content wrapping of brain retrievals).
5. Seed the brain with 5–10 test pages (e.g., a few markdown notes about this repo
   itself) so retrieval is testable.
6. Add `brain/README.md`: what was installed, config locations, how to search from CLI,
   how to add a page manually, how to turn it all off.

Verification checklist (show me results):
- [ ] From a fresh Claude Code terminal session in this repo: asking a question answered
      only by a seeded page returns a cited answer via the brain tools.
- [ ] Same via the Telegram bot.
- [ ] Same via Mission Control chat.
- [ ] A cron-spawned session has the tools available (show config/log evidence).
- [ ] Brain-retrieved content is wrapped as untrusted in the final prompt (show the code
      path).
- [ ] Existing behavior unregressed: old memory system still works; a normal task
      run-through (create task → chat → activity feed) behaves as before.
- [ ] `git status` clean, phase tagged.
STOP for my "continue."

## PHASE 2 — Ingestion + scheduled enrichment (target: the brain feeds itself)

Tasks:
1. Define page schemas fitting my data, using gbrain's schema mechanism: at minimum
   `note` (Telegram/voice), `session-summary`, `finance-report`, `task-digest`. Keep
   schemas in `brain/schemas/` (or gbrain's convention) under version control.
2. Build small adapters (new modules, minimal touching of existing code) that feed
   gbrain's ingestion inbox from my existing streams, in this priority order:
   a. Telegram message + voice-transcript stream (transcripts already exist post-Whisper),
   b. session summaries at session end (hook the existing session lifecycle/logging),
   c. Finance OS monthly report output,
   d. completed-task digests from the kanban/activity stream.
   Each adapter: idempotent (no duplicate pages on retry), failure-isolated (ingestion
   failure must never break the user-facing flow), and logged to the existing ops/
   activity logging.
3. Register jobs in MY cron scheduler that (a) process the ingestion inbox and (b) run
   gbrain's enrichment/dream-cycle work nightly. Confirm gbrain's own daemon/scheduler
   is NOT left running.
4. Backfill: offer me a one-shot script to import recent history (e.g., last 90 days of
   Telegram transcripts and session logs). Ask before running; show estimated embedding
   cost first (page count × provider pricing).

Verification checklist:
- [ ] Send a Telegram voice note with a unique fake fact → within one scheduled cycle
      (or a manually triggered run), a brain search for that fact returns it, cited.
- [ ] Finish a session → a session-summary page exists.
- [ ] Nightly jobs visible in my scheduler UI/logs; no gbrain daemon process running.
- [ ] Kill the brain (stop/rename its dir) → Telegram and chat still work (ingestion
      fails gracefully, logged).
- [ ] Duplicate-ingestion test: replaying the same event does not create a second page.
STOP for my "continue."

## PHASE 3 — Promote to Supabase + demote old memory + surface in Mission Control

Tasks:
1. Migrate the brain from PGLite to my existing Supabase Postgres following gbrain's
   documented path. Ask me for connection env vars; require pgvector confirmed enabled.
   Keep the PGLite brain as a frozen backup until I confirm parity.
2. Demote the SQLite/FTS5 memory: it keeps only short-term conversational continuity
   (recent-context window); long-term facts/preferences retrieval switches to brain
   search. Do this behind a config flag (`MEMORY_MODE=hybrid|legacy`) so I can flip back
   instantly. Migrate existing high-salience long-term memories into brain pages (with
   my confirmation on the export before import).
3. Add a "Brain" page to Mission Control: search box → gbrain query → cited answer +
   source pages + the brain's "gaps" output if available. Follow the dashboard's
   existing UI patterns and auth. Read-only in v1.
4. Update `brain/README.md` with the Supabase setup, the memory-mode flag, rollback
   steps, and a cost note (what drives embedding spend).

Verification checklist:
- [ ] Same cited-answer tests as Phase 1 pass against Supabase.
- [ ] `MEMORY_MODE=legacy` flips cleanly back to old behavior.
- [ ] Brain page in Mission Control returns cited results; respects existing auth.
- [ ] A migrated long-term memory from the old system is retrievable via brain search.
- [ ] Rollback rehearsal documented (and PGLite backup intact).
STOP. Final deliverable: a summary of everything changed, all env vars now required,
monthly cost estimate based on actual Phase 2–3 usage, and suggested next steps
(e.g., multi-user scoping if the team grows).
```

---

## Quick reference — your interaction points during the run

| When | You do |
|---|---|
| After Phase 0 | Read the 1-page design, approve or adjust |
| Phase 1, step 2 | Add embedding env vars to `.env`, say "done" |
| End of each phase | Actually run the manual checks (Telegram question, chat question), then say "continue" |
| Phase 2, step 4 | Approve/decline backfill after seeing the cost estimate |
| Phase 3, step 1 | Add Supabase connection env vars; confirm pgvector enabled |
| Phase 3, step 2 | Review the exported memories before they're imported into the brain |

---

## PART C — Field notes from the first implementation

**Source:** `pedro3087/b-os-v1-sf`, 2026-07-07, Windows 11, gbrain v0.42.57, branch `feature/gbrain-integration`, tags `gbrain-phase-1` / `gbrain-phase-2`. Phases 1–2 fully verified; Phase 3 code complete (migration pending Supabase). Give this whole section to the agent along with Part B — each note says what to do differently or what to check first.

### C1 — The MCP inheritance crux (verify this before anything else)

The single fact Phase 1 hinges on: how the Agent Server spawns SDK sessions. In this codebase every `query()` call used `settingSources: ['project', 'user']`, which means **one user-scope registration (`claude mcp add --scope user gbrain -- <abs-path> serve`) reaches every surface — terminal, Telegram, dashboard chat, cron — with zero core-code changes.** Make Phase 0 confirm the target repo's equivalent before designing anything. If the target builds session config programmatically without user settingSources, plan the fallback: an additive `mcpServers` option in the spawn call behind an env flag.

Fast Phase-1 smoke test that exercises the exact config spawned sessions use:
```bash
claude -p --permission-mode bypassPermissions \
  "Use the gbrain MCP search tool to find <seeded fact>. Reply with the fact and the page slug."
```

### C2 — `gbrain import` silently skips gitignored files (cost us an hour)

The obvious design — an in-repo `brain/inbox/` directory, gitignored because it's transient — imports **zero pages, with no error** (`0 imported, 0 skipped`). gbrain intentionally honors `.gitignore` inside git repos. Put the ingestion inbox **outside the repo** (`~/.gbrain/inbox/<project>/`): it fixes the import AND is better privacy posture — conversation transcripts can never be accidentally committed. Keep only curated pages (`brain/pages/`) and schema docs in the repo.

### C3 — Windows-specific landmines (all solvable, ~30 min total)

- **bun via npm ≠ bun on PATH for gbrain's shim.** If bun was installed with `npm i -g bun`, gbrain's `~/.bun/bin/gbrain.exe` shim fails with "bun is not installed in %PATH%". Fix: copy the real `bun.exe` (from `<node>/node_modules/bun/bin/`) into `~/.bun/bin/` and add that dir to the **persistent user PATH** (registry, not just the current shell — Claude Code must resolve it when spawning the MCP server).
- **Blocked postinstall** (gbrain issue #218): `bun install -g` blocks the migration hook. Run `gbrain apply-migrations --yes` manually after install.
- **`better-sqlite3@9.x` cannot install on Node 22** without a C++ toolchain (no prebuilds). If the host system uses it, bump to `^11` (API-compatible) — this was a pre-existing base-system bug that only surfaced during integration.
- **vitest's default forks pool flakes on Windows** (`tinypool spawn UNKNOWN`). Pin `pool: 'threads'` in `vitest.config.ts`.
- **`jq` is often missing on Windows** — gstack helper scripts (repo-policy etc.) degrade; the underlying JSON files can be written by hand (see `~/.gstack/gbrain-repo-policy.json`, schema `{"_schema_version":2,"<host/org/repo>":"read-write"}`).
- gbrain itself is Mac/Linux-first but everything used here (init, import, search, serve/MCP, doctor) worked on Windows; recent releases carry Windows fixes.

### C4 — Zero-key start is real and fine

`gbrain init --pglite --no-embedding` + `gbrain config set search.mode balanced` gives a fully working brain at $0: keyword/FTS search, cited results, all MCP tools. Balanced mode doesn't use LLM expansion, so it needs no OpenAI key either. Semantic search is a later one-liner (`gbrain config set embedding_model …` + `gbrain embed --stale`). Don't let embedding-provider selection block Phase 1. Expect a benign `ze_embedding_health` doctor warning until a key is added.

### C5 — Ingestion architecture that worked (deviates from Part B's job list)

Part B asks for a cron job that "processes the ingestion inbox." Don't burn an LLM session hourly for a file import. The shape that worked:

1. **One choke point.** Find where the target system already persists conversation turns (here: `saveConversationTurn()` covered both Telegram and dashboard chat). Hook exactly there — one line.
2. **Pure-code adapter** (`brain.ts`): redact secrets → write markdown with a **content-hashed slug** (idempotent by construction) → atomic tmp+rename → debounced (~60s) `gbrain import <inbox> --no-embed` as a child process. No LLM anywhere in the request path. This is gbrain's own "deterministic collectors" doctrine — code collects, LLM judges.
3. **One nightly LLM job** (here `brain-dream`, 3 AM, its own cron category): catch-up import + synthesize `session-summary` pages from yesterday's notes + `gbrain dream`. Session summaries at *session end* (Part B's original idea) would mean an LLM call per conversation — nightly batch is cheaper and works.
4. **Hard contracts, unit-tested:** adapter never throws (dead brain = files queue up, user flow unaffected); `BRAIN_INGEST=off` kill switch; duplicate replay → same slug → `0 pages imported`.

### C6 — PGLite is single-writer; design reads to degrade

Every Claude session spawns its own `gbrain serve`, and CLI calls (`import`, `search`, `dream`) contend for the same PGLite lock. We observed one transient search failure from this. Rules: every read path returns `[]`/empty on failure instead of blocking or throwing (the hybrid memory context then just carries recent turns); schedule dream/sync at night; if contention becomes chronic, switch to one shared `gbrain serve --http` daemon and re-register the MCP with `-t http`.

### C7 — MEMORY_MODE demotion: smaller than it sounds

`hybrid` (default) = recent-N turns from the legacy store + top-3 brain search results (8s timeout, cited by slug), both wrapped in the existing external-data markers; `legacy` = old behavior, untouched code path. Nothing is deleted either way — rollback is one env var. If the target system has no existing memory to demote, skip the flag and just inject brain results. Note: Part B's "migrate high-salience memories" step is vacuous on a fresh install (no memory DB exists until the agent server has actually run).

### C8 — Misc facts that save time

- `gbrain search` has **no `--json`**; parse lines matching `^\[score\] slug -- excerpt` (continuation lines belong to the previous result).
- `gbrain schema list/show` was inconsistent in v0.42; frontmatter `type:` conventions documented in `brain/schemas/README.md` worked fine as the schema contract.
- Security wrapping: brain content entering sessions as **MCP tool results needs no extra wrapping** (it's tool output, not prompt text). Only wrap where *your* code concatenates brain content into prompts (reuse the repo's existing wrapper).
- The Mission Control "Brain" page pattern: MC API route (platform auth) → proxy with the existing gateway bearer → new `GET /brain/search` on the Agent Server → `brainSearch()`. Copy an existing proxy route (e.g. cron) — total ~150 lines including UI.
- Phase gates when the base system isn't fully configured: live per-surface checks (real Telegram message, real cron run) may be blocked. Config-level evidence + the C1 headless smoke test is an acceptable interim — but **write the deferred checks down explicitly** at each gate and re-run them when the base system comes up.
- Cost reality at personal scale: $0 embeddings (keyword mode) + one nightly LLM session (weekly-shared cron category) + Supabase free tier. The Part A cost worry ($5–15/mo) only starts when embeddings are enabled.