# Supabase Tables

One shared Supabase project backs Mission Control and Finance OS (decided during
setup, July 2026). Full SQL schemas live in `docs/SETUP_PROMPT.md`.

## Mission Control tables

`profiles`, `agents`, `tasks`, `task_assignees`, `task_labels`, `task_relations`,
`labels`, `documents`, `messages`, `message_attachments`, `activities`,
`notifications`, `chat_sessions`, `chat_messages`, `conversations`,
`saved_views`, `push_subscriptions`, `drawings`.

Notable: `conversations` logs Agent Server webhook events (start/end/error);
`push_subscriptions` stores Web Push endpoints for PWA notifications;
a trigger on `auth.users` auto-creates `profiles` rows on signup.

## Finance OS tables

`cuentas` (accounts: debito/credito/efectivo), `transacciones` (ingreso/gasto/
transferencia), `gastos_mensuales` (monthly recurring), `gastos_anuales`
(annual recurring), `allowed_emails` (login allowlist), `user_config`
(per-user settings incl. the AI CFO system prompt), `agent_sessions`,
`agent_actions`.

Auth: email/password via Supabase Auth; only emails in the allowlist can log in
(`ALLOWED_EMAILS` env var for Mission Control, `allowed_emails` table for
Finance OS).
