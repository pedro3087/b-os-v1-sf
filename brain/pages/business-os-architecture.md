# Business OS Architecture

Business OS is a three-component personal AI operating system:

1. **Mission Control** — Next.js 16 PWA dashboard (Kanban board, AI chat, activity feed, cron UI, calendar, Excalidraw drawing). Runs on localhost:3000 or Vercel. Backed by Supabase.
2. **Agent Server** — Node/TypeScript daemon wrapping the Claude Agent SDK. Includes a Telegram bot (grammY), voice pipeline (Groq Whisper STT + ElevenLabs TTS), cron scheduler, and an HTTP API on localhost:3099.
3. **Finance OS** — finance tracker with an AI CFO agent (OpenRouter). Runs on localhost:3001 or Vercel.

Key architectural fact: the Agent Server and the Claude Code CLI share the same
session pool at `~/.claude/projects/<encoded-cwd>/*.jsonl`. A conversation started
in Mission Control can be resumed in the terminal with `claude --resume` and
vice versa. SDK sessions are the source of truth; Supabase stores messages for
persistence and search.

Every SDK session spawned by the Agent Server uses
`settingSources: ['project', 'user']` and `permissionMode: 'bypassPermissions'`
with `cwd` set to the repo root. This is why user-scope MCP servers (like gbrain)
are inherited by all surfaces: terminal, Telegram, Mission Control chat, and cron.
