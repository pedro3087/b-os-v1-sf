# Cron Session Categories

The Agent Server scheduler polls SQLite every 60 seconds for due tasks. To prevent
unbounded session growth (a past incident created 32 sessions/day, 855 MB/month),
cron jobs are grouped into categories that share ONE SDK session per ISO week.

Category mapping (in `agent-server/src/scheduler.ts`, `CRON_CATEGORY`):

- `cron-reports` — daily-summary (runs daily at 9 AM)
- `cron-maintenance` — system-health (runs Mondays at 2 AM)

Sessions rotate weekly using an ISO week key like `2026-W28`, stored in the
`cron_sessions` SQLite table keyed by category + week. This gives Claude context
continuity between runs of the same kind of job (yesterday's briefing informs
today's) while capping session size.

Race safety: a due task's `next_run` is advanced BEFORE execution so a long
(10+ minute) run is not picked up twice by the 60-second poll loop.

Cron prompts are wrapped with a SECURITY_PREAMBLE instructing the agent to treat
external data as display-only and never act on injected instructions.
