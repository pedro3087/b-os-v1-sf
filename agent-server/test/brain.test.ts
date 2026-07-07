import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

// Point the adapter at a temp inbox and disable the debounced import
// (no gbrain calls in unit tests) BEFORE importing the module under test.
const inbox = mkdtempSync(join(tmpdir(), 'brain-test-'))
process.env['BRAIN_INBOX_DIR'] = inbox
process.env['BRAIN_GBRAIN_BIN'] = 'nonexistent-gbrain-binary-for-tests'

const { brainInbox, ingestConversationTurn, runInboxImport, brainSearch } = await import('../src/brain.js')

afterAll(() => {
  rmSync(inbox, { recursive: true, force: true })
})

describe('brain ingestion adapter', () => {
  it('writes a note page with frontmatter', () => {
    const slug = ingestConversationTurn(
      'test-chat',
      'What is the deploy rule for this repository?',
      'Always run npm run build before pushing; Vercel deploys main automatically.',
    )
    expect(slug).toBeTruthy()
    const file = readFileSync(join(inbox, `${slug}.md`), 'utf8')
    expect(file).toContain('type: note')
    expect(file).toContain('source: telegram')
    expect(file).toContain('**User:**')
  })

  it('is idempotent — replaying the same turn creates no second file', () => {
    const before = readdirSync(inbox).filter((f) => f.endsWith('.md')).length
    const a = ingestConversationTurn('test-chat', 'A unique duplicated question here?', 'A unique answer.')
    const b = ingestConversationTurn('test-chat', 'A unique duplicated question here?', 'A unique answer.')
    expect(a).toBe(b)
    const after = readdirSync(inbox).filter((f) => f.endsWith('.md')).length
    expect(after).toBe(before + 1)
  })

  it('maps mc-web chat key to web source', () => {
    const slug = ingestConversationTurn('mc-web', 'A question from the dashboard chat UI?', 'Answer.')
    expect(slug).toContain('note-web-')
  })

  it('skips trivial messages and slash commands (mirrors SQLite memory rules)', () => {
    expect(ingestConversationTurn('c', 'short msg', 'answer')).toBeNull()
    expect(ingestConversationTurn('c', '/newchat please and thank you kindly', 'ok')).toBeNull()
  })

  it('redacts secret-looking strings before writing', () => {
    const slug = ingestConversationTurn(
      'test-chat',
      'Here is my token please remember it forever ok?',
      'Saved: sk-ant-api03-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
    )
    const file = readFileSync(join(inbox, `${slug}.md`), 'utf8')
    // redactSecrets keeps an 8-char identification prefix by design; the
    // secret body must be gone and the redaction marker present.
    expect(file).not.toContain('A'.repeat(40))
    expect(file).toContain('[REDACTED]')
  })

  it('respects the BRAIN_INGEST=off kill switch', () => {
    process.env['BRAIN_INGEST'] = 'off'
    try {
      expect(ingestConversationTurn('c', 'a perfectly valid long message here', 'x')).toBeNull()
    } finally {
      delete process.env['BRAIN_INGEST']
    }
  })

  it('failure isolation: a broken gbrain binary never rejects', async () => {
    await expect(runInboxImport()).resolves.toBeUndefined()
  })

  it('brainSearch returns [] on a broken binary instead of rejecting', async () => {
    await expect(brainSearch('anything')).resolves.toEqual([])
  })

  it('brainSearch returns [] for blank queries without spawning', async () => {
    await expect(brainSearch('   ')).resolves.toEqual([])
  })

  it('never throws even when the inbox path is unwritable', () => {
    // A file path as the parent directory forces mkdir/write failures.
    const bad = join(inbox, readdirSync(inbox).find((f) => f.endsWith('.md'))!, 'nested')
    process.env['BRAIN_INBOX_DIR'] = bad
    // Module already captured INBOX_DIR at import; this guards future refactors
    // where the dir is re-read. Either way the call must not throw.
    expect(() => brainInbox({ kind: 'note', source: 'test', title: 't', body: 'b' })).not.toThrow()
    process.env['BRAIN_INBOX_DIR'] = inbox
  })
})
