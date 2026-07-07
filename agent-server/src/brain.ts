/**
 * GBrain ingestion adapter — deterministic collector (Phase 2 of docs/gbrain-setup.md).
 *
 * Design contract:
 *  - NEVER throws: an ingestion failure must never break a user-facing flow.
 *  - Idempotent: slugs are content-hashed; replaying an event rewrites the same
 *    file, and `gbrain import` skips unchanged content.
 *  - No LLM in the request path: adapters write markdown to brain/inbox/, a
 *    debounced `gbrain import` (pure child process) lands it in the brain.
 *    LLM enrichment happens in the nightly `brain-dream` cron job.
 *  - Kill-switch: BRAIN_INGEST=off disables everything.
 */

import { createHash } from 'crypto'
import { execFile } from 'child_process'
import { mkdirSync, writeFileSync, renameSync, existsSync, readFileSync } from 'fs'
import { homedir } from 'os'
import { join } from 'path'
import { redactSecrets } from './security.js'
import { logger } from './logger.js'
import { opsLogger } from './ops-logger.js'

// Outside the repo on purpose: (a) transcripts must never risk being committed,
// (b) `gbrain import` honors .gitignore, so an ignored in-repo inbox would be
// silently skipped (verified in Phase 2).
const INBOX_DIR = process.env['BRAIN_INBOX_DIR'] ?? join(homedir(), '.gbrain', 'inbox', 'business-os')
const IMPORT_DEBOUNCE_MS = 60_000
const IMPORT_TIMEOUT_MS = 120_000
const MAX_SIDE_CHARS = 2_000

function enabled(): boolean {
  return process.env['BRAIN_INGEST'] !== 'off'
}

/** Resolve the gbrain binary: explicit override → ~/.bun/bin → PATH lookup. */
export function gbrainBin(): string {
  const override = process.env['BRAIN_GBRAIN_BIN']
  if (override) return override
  const bunBin = join(homedir(), '.bun', 'bin', process.platform === 'win32' ? 'gbrain.exe' : 'gbrain')
  return existsSync(bunBin) ? bunBin : 'gbrain'
}

export interface BrainPage {
  kind: 'note' | 'session-summary' | 'finance-report' | 'task-digest'
  source: string
  title: string
  body: string
  date?: Date
}

/**
 * Write a page into brain/inbox/ (atomic tmp+rename). Returns the slug, or
 * null when disabled/failed. Never throws.
 */
export function brainInbox(page: BrainPage): string | null {
  if (!enabled()) return null
  try {
    const date = page.date ?? new Date()
    const day = date.toISOString().slice(0, 10)
    const hash = createHash('sha1').update(page.body).digest('hex').slice(0, 10)
    const slug = `${page.kind}-${page.source}-${day}-${hash}`

    const content = [
      '---',
      `title: ${JSON.stringify(page.title.slice(0, 120))}`,
      `type: ${page.kind}`,
      `source: ${page.source}`,
      `date: ${day}`,
      `tags: [business-os, ${page.kind}]`,
      '---',
      '',
      page.body,
      '',
    ].join('\n')

    mkdirSync(INBOX_DIR, { recursive: true })
    const file = join(INBOX_DIR, `${slug}.md`)
    // Idempotency fast-path: identical content already on disk → done.
    if (existsSync(file) && readFileSync(file, 'utf8') === content) return slug

    const tmp = `${file}.tmp-${process.pid}`
    writeFileSync(tmp, content, 'utf8')
    renameSync(tmp, file)

    logger.debug({ slug }, 'brain inbox write')
    scheduleInboxImport()
    return slug
  } catch (err) {
    logger.warn({ err }, 'brain inbox write failed (ignored)')
    return null
  }
}

/**
 * Collect a conversation turn as a `note` page. Mirrors the SQLite memory
 * trigger (skips trivial messages and slash commands). Secrets are redacted
 * on BOTH sides before anything touches disk.
 */
export function ingestConversationTurn(
  chatKey: string,
  userMsg: string,
  assistantMsg: string,
): string | null {
  if (!enabled()) return null
  if (userMsg.length <= 20 || userMsg.startsWith('/')) return null

  const source = chatKey === 'mc-web' ? 'web' : 'telegram'
  const body = [
    `**User:** ${redactSecrets(userMsg.slice(0, MAX_SIDE_CHARS))}`,
    '',
    `**Assistant:** ${redactSecrets(assistantMsg.slice(0, MAX_SIDE_CHARS))}`,
  ].join('\n')

  return brainInbox({
    kind: 'note',
    source,
    title: userMsg.slice(0, 80),
    body,
  })
}

// ─── Read path: keyword search (used by MEMORY_MODE=hybrid and /brain/search) ─

export interface BrainSearchResult {
  score: number
  slug: string
  excerpt: string
}

const SEARCH_TIMEOUT_MS = 8_000
const RESULT_LINE = /^\[([\d.]+)\]\s+(\S+)\s+--\s?(.*)$/

/**
 * Run `gbrain search` and parse its `[score] slug -- excerpt` output.
 * Never rejects — any failure (missing binary, timeout, bad output) returns [].
 */
export function brainSearch(queryText: string, limit = 5): Promise<BrainSearchResult[]> {
  if (!enabled()) return Promise.resolve([])
  const q = queryText.trim().slice(0, 500)
  if (!q) return Promise.resolve([])

  return new Promise((resolve) => {
    execFile(
      gbrainBin(),
      ['search', q, '--limit', String(limit)],
      { timeout: SEARCH_TIMEOUT_MS, windowsHide: true },
      (err, stdout) => {
        if (err) {
          logger.warn({ err: String(err).slice(0, 200) }, 'brain search failed (ignored)')
          resolve([])
          return
        }
        const results: BrainSearchResult[] = []
        let current: BrainSearchResult | null = null
        for (const line of stdout.split('\n')) {
          const m = RESULT_LINE.exec(line)
          if (m) {
            if (current) results.push(current)
            current = { score: Number(m[1]), slug: m[2], excerpt: m[3] }
          } else if (current && line.trim()) {
            current.excerpt += ` ${line.trim()}`
          }
        }
        if (current) results.push(current)
        for (const r of results) r.excerpt = r.excerpt.slice(0, 400)
        resolve(results)
      },
    )
  })
}

// ─── Debounced deterministic import ──────────────────────────────────────────

let importTimer: ReturnType<typeof setTimeout> | null = null
let importRunning = false
let importQueued = false

/** Debounce: burst of turns → one `gbrain import` ~60s later. */
export function scheduleInboxImport(): void {
  if (!enabled()) return
  if (importTimer) clearTimeout(importTimer)
  importTimer = setTimeout(() => {
    importTimer = null
    void runInboxImport()
  }, IMPORT_DEBOUNCE_MS)
  // Don't keep the process alive just for a pending import.
  importTimer.unref?.()
}

/**
 * Run `gbrain import brain/inbox --no-embed` as a child process.
 * Serialized (PGLite is single-writer); failures are logged and swallowed —
 * inbox files simply wait for the next attempt or the nightly job.
 */
export function runInboxImport(): Promise<void> {
  if (importRunning) {
    importQueued = true
    return Promise.resolve()
  }
  importRunning = true

  return new Promise((resolve) => {
    execFile(
      gbrainBin(),
      ['import', INBOX_DIR, '--no-embed'],
      { timeout: IMPORT_TIMEOUT_MS, windowsHide: true },
      (err, stdout) => {
        importRunning = false
        if (err) {
          logger.warn({ err: String(err) }, 'brain inbox import failed (ignored)')
          opsLogger.log('agent_error', 'system', { error: `brain import: ${String(err).slice(0, 200)}` })
        } else {
          const summary = stdout.split('\n').find((l) => l.includes('imported'))?.trim() ?? 'ok'
          logger.info({ summary }, 'brain inbox import')
        }
        if (importQueued) {
          importQueued = false
          scheduleInboxImport()
        }
        resolve()
      },
    )
  })
}
