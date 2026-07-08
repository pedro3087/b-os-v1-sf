'use client'
import { useState, useCallback, FormEvent } from 'react'
import { Brain, Search, Loader2, WifiOff } from 'lucide-react'

interface BrainResult {
  score: number
  slug: string
  excerpt: string
}

interface BrainResponse {
  query: string
  results: BrainResult[]
  offline?: boolean
}

export function BrainSearch() {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<BrainResult[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [offline, setOffline] = useState(false)

  const runSearch = useCallback(async (e: FormEvent) => {
    e.preventDefault()
    const q = query.trim()
    if (!q || loading) return
    setLoading(true)
    setOffline(false)
    try {
      const res = await fetch(`/api/brain/search?q=${encodeURIComponent(q)}`)
      const data = (await res.json()) as BrainResponse
      setResults(data.results ?? [])
      setOffline(!!data.offline)
    } catch {
      setResults([])
      setOffline(true)
    } finally {
      setLoading(false)
    }
  }, [query, loading])

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      <div className="flex items-center gap-3 mb-6">
        <Brain className="size-6 text-purple-400" />
        <h1 className="text-lg font-semibold text-white">Brain</h1>
        <span className="text-[10px] uppercase tracking-widest text-white/30 bg-white/[0.06] px-2 py-0.5 rounded-full">
          read-only
        </span>
      </div>

      <form onSubmit={runSearch} className="flex gap-2 mb-6">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-white/30" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search the knowledge base…"
            className="w-full bg-white/[0.05] border border-white/[0.08] rounded-lg pl-9 pr-3 py-2.5 text-sm text-white placeholder:text-white/25 focus:outline-none focus:border-purple-500/40"
          />
        </div>
        <button
          type="submit"
          disabled={loading || !query.trim()}
          className="px-4 py-2.5 rounded-lg text-sm font-medium bg-purple-500/15 text-purple-300 border border-purple-500/20 hover:bg-purple-500/25 disabled:opacity-40 transition-colors"
        >
          {loading ? <Loader2 className="size-4 animate-spin" /> : 'Search'}
        </button>
      </form>

      {offline && (
        <div className="flex items-center gap-2 text-amber-400/80 text-xs mb-4">
          <WifiOff className="size-3.5" />
          Agent Server unreachable — is it running on this machine?
        </div>
      )}

      {results !== null && !offline && results.length === 0 && (
        <p className="text-white/30 text-sm">No results. The brain answers from its indexed pages — try different terms.</p>
      )}

      <div className="space-y-3">
        {results?.map((r) => (
          <div
            key={r.slug}
            className="rounded-xl border border-white/[0.07] bg-white/[0.03] px-4 py-3"
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-mono text-purple-300/90">{r.slug}</span>
              <span className="text-[10px] text-white/25 tabular-nums">{r.score.toFixed(3)}</span>
            </div>
            <p className="text-sm text-white/60 leading-relaxed">{r.excerpt}</p>
          </div>
        ))}
      </div>

      {results === null && (
        <p className="text-white/25 text-xs leading-relaxed">
          Cited results come from the GBrain knowledge base — seed pages, ingested
          conversation notes, and nightly session summaries. Sources: <code className="text-white/40">brain/pages/</code> and
          automatic ingestion (see <code className="text-white/40">brain/README.md</code>).
        </p>
      )}
    </div>
  )
}
