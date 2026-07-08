# Deploy & Conventions

## Deploy

All web projects (Mission Control, Finance OS) deploy automatically via
GitHub → Vercel on push to `main`. Never deploy manually. Always run
`npm run build` locally before pushing — pushing broken code is a golden-rule
violation.

The Agent Server runs on the user's own machine (Windows in this install),
as a PM2 background service in production.

## Golden rules (from CLAUDE.md)

1. Never fabricate data — if a data point is missing, say so.
2. Never mix time windows when comparing metrics.
3. Always verify with real queries (Supabase, database, API) before reporting metrics.
4. Validate before deploying (`npm run build` / `npm run typecheck`).
5. Hooks are for the Claude Code IDE only — guard every hook with
   `if (process.env.AGENT_SERVER_DAEMON) process.exit(0)` so the Agent Server
   daemon never recursively spawns agent sessions.

## Repo

- Remote: https://github.com/pedro3087/b-os-v1-sf (origin since July 2026;
  forked from daniel-carreon/business-os-template).
- GBrain integration work happens on the `feature/gbrain-integration` branch.
