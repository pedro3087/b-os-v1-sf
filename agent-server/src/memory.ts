import {
  searchMemoriesFTS,
  getRecentMemories,
  touchMemory,
  saveMemory,
  decayMemories as dbDecayMemories,
} from './db.js'
import { wrapMemoryContext, redactSecrets } from './security.js'
import { ingestConversationTurn, brainSearch } from './brain.js'

// Signals indicating semantic memory (something about the user / preferences)
const SEMANTIC_PATTERN = /\b(my|i am|i'm|i'm|i prefer|remember|always|never|i work|i use|i live|i like|i hate|my name|my business|my project)\b/i

/**
 * MEMORY_MODE (Phase 3 of docs/gbrain-setup.md):
 *  - 'hybrid' (default): SQLite is demoted to short-term conversational
 *    continuity (recent turns only); long-term recall comes from GBrain search.
 *  - 'legacy': the original behavior — FTS5 + recent, SQLite only. Instant
 *    rollback switch; set MEMORY_MODE=legacy in agent-server/.env.
 */
export function memoryMode(): 'hybrid' | 'legacy' {
  return process.env['MEMORY_MODE'] === 'legacy' ? 'legacy' : 'hybrid'
}

/**
 * Builds the memory context to inject before the user's message.
 *  - hybrid: recent SQLite memories (last 5, continuity) + GBrain search (top 3).
 *  - legacy: FTS5 search (top 3) + recent memories (last 5), SQLite only.
 * Both paths wrap the result as external untrusted data.
 */
export async function buildMemoryContext(chatId: string, userMessage: string): Promise<string> {
  if (memoryMode() === 'hybrid') {
    const [brainResults, recentResults] = await Promise.all([
      brainSearch(userMessage, 3), // never rejects; [] on any failure
      Promise.resolve(getRecentMemories(chatId, 5)),
    ])

    for (const m of recentResults) touchMemory(m.id)

    const lines = [
      ...recentResults.map((m) => `- ${m.content} (recent)`),
      ...brainResults.map((r) => `- ${r.excerpt} (brain: ${r.slug})`),
    ]
    if (lines.length === 0) return ''
    return wrapMemoryContext(lines.join('\n'))
  }

  const ftsResults = searchMemoriesFTS(chatId, userMessage, 3)
  const recentResults = getRecentMemories(chatId, 5)

  // Deduplicate by id
  const seen = new Set<number>()
  const combined = [...ftsResults, ...recentResults].filter((m) => {
    if (seen.has(m.id)) return false
    seen.add(m.id)
    return true
  })

  if (combined.length === 0) return ''

  // Touch each memory (updates accessed_at and reinforces salience)
  for (const m of combined) {
    touchMemory(m.id)
  }

  const lines = combined.map((m) => `- ${m.content} (${m.sector})`).join('\n')
  return wrapMemoryContext(lines)
}

/**
 * Saves a conversation turn to the memory database.
 * Detects if it's semantic (about the user) or episodic (general conversation).
 */
export async function saveConversationTurn(
  chatId: string,
  userMsg: string,
  assistantMsg: string
): Promise<void> {
  // Skip trivial messages or commands
  if (userMsg.length <= 20 || userMsg.startsWith('/')) return

  const sector: 'semantic' | 'episodic' = SEMANTIC_PATTERN.test(userMsg) ? 'semantic' : 'episodic'

  // Save the user+assistant pair as a single memory (redact secrets from agent output)
  const content = `User: ${userMsg.slice(0, 500)}\nAssistant: ${redactSecrets(assistantMsg.slice(0, 500))}`
  saveMemory(chatId, content, sector)

  // Long-term memory: mirror the turn into the GBrain inbox (never throws,
  // BRAIN_INGEST=off disables). See agent-server/src/brain.ts.
  ingestConversationTurn(chatId, userMsg, assistantMsg)
}

/**
 * Daily decay: salience *= 0.98 for memories older than 24h.
 * Auto-deletes memories with salience < 0.1.
 */
export function runDecaySweep(): void {
  dbDecayMemories()
}
