import type { Paper, Settings, AiProviderId } from '../types'

// ---------------------------------------------------------------------------
// System prompt — strict verbatim grounding
// ---------------------------------------------------------------------------

export const SYSTEM_PROMPT = [
  'You are a careful research summarizer. Summarize the paper strictly from the abstract text the user supplies.',
  'Write the summary in about 60–75 words, or as three crisp lines of at most 15 words each, in this exact shape:',
  'Question • Key Result • Takeaway',
  'Rules:',
  '- Never use outside knowledge, never invent findings, never prescribe advice or interpret beyond the abstract.',
  '- Preserve every number, n, %, p-values, OR/HR/RR and 95% CI exactly as written in the abstract.',
  '- If the abstract lacks the numbers, say so; do not fabricate them.',
  '- Output only the summary text, no preamble.',
].join('\n')

export interface AiSummary {
  /** Display text for the card's summary area. */
  text: string
  /** 'ai' when produced by an engine, 'verbatim' when verbatim/fallback. */
  source: 'ai' | 'verbatim'
  model?: string
  cached?: boolean
  /** Set when the AI engine failed and the verbatim fallback was used. */
  unavailableReason?: string
}

// ---------------------------------------------------------------------------
// Provider presets
// ---------------------------------------------------------------------------

export interface AiProviderPreset {
  id: AiProviderId
  label: string
  defaultBaseUrl: string
  defaultModel: string
}

export const AI_PRESETS: Record<AiProviderId, AiProviderPreset> = {
  openai: { id: 'openai', label: 'OpenAI-Compatible', defaultBaseUrl: 'https://api.openai.com/v1', defaultModel: 'gpt-4o-mini' },
  gemini: { id: 'gemini', label: 'Google Gemini', defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta', defaultModel: 'gemini-2.0-flash' },
  groq: { id: 'groq', label: 'Groq', defaultBaseUrl: 'https://api.groq.com/openai/v1', defaultModel: 'llama-3.1-8b-instant' },
  openrouter: { id: 'openrouter', label: 'OpenRouter', defaultBaseUrl: 'https://openrouter.ai/api/v1', defaultModel: 'openai/gpt-4o-mini' },
  custom: { id: 'custom', label: 'Custom Endpoint', defaultBaseUrl: '', defaultModel: '' },
}

// ---------------------------------------------------------------------------
// Mode resolution
// ---------------------------------------------------------------------------

export function resolveSummaryMode(settings: Settings): 'verbatim' | 'ai' {
  return settings.summaryMode === 'ai' ? 'ai' : 'verbatim'
}

export function isAiEngineConfigured(settings: Settings): boolean {
  if (settings.aiEngine === 'off') return false
  if (settings.aiEngine === 'local') {
    return Boolean(settings.aiLocalUrl.trim()) && Boolean(settings.aiLocalModel.trim())
  }
  if (settings.aiEngine === 'builtin') return settings.aiBuiltinAvailable === true
  // BYOK
  if (!settings.aiApiKey.trim() || !settings.aiModel.trim()) return false
  const preset = AI_PRESETS[settings.aiProvider]
  if (settings.aiProvider !== 'custom') {
    return Boolean(settings.aiBaseUrl.trim()) || Boolean(preset?.defaultBaseUrl)
  }
  return Boolean(settings.aiBaseUrl.trim())
}

// ---------------------------------------------------------------------------
// Timeout + HTTP helpers
// ---------------------------------------------------------------------------

const AI_TIMEOUT_MS = 10000

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('timeout')), timeoutMs)
    promise.then(
      (v) => {
        window.clearTimeout(timer)
        resolve(v)
      },
      (e) => {
        window.clearTimeout(timer)
        reject(e)
      },
    )
  })
}

async function postJson(url: string, init: RequestInit): Promise<unknown> {
  const response = await fetch(url, init)
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`)
  }
  return (await response.json()) as unknown
}

// ---------------------------------------------------------------------------
// Prompt input
// ---------------------------------------------------------------------------

export function paperToPromptInput(paper: Paper): string {
  const abstractText = [paper.abstract, ...paper.abstractSections.map((s) => s.text)]
    .filter((t) => t && t.trim())
    .join('\n\n')
  return `${abstractText.trim()}\n\nTitle: ${paper.title}`;
}

// ---------------------------------------------------------------------------
// Provider implementations
// ---------------------------------------------------------------------------

async function callChatCompletions(
  baseUrl: string,
  apiKey: string,
  model: string,
  userMessage: string,
): Promise<string> {
  const url = `${baseUrl.replace(/\/+$/, '')}/chat/completions`
  const response = await withTimeout(
    postJson(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userMessage },
        ],
      }),
    }),
    AI_TIMEOUT_MS,
  )
  const choices = (response as { choices?: Array<{ message?: { content?: string } }> }).choices
  const content = choices?.[0]?.message?.content
  if (typeof content !== 'string' || !content.trim()) {
    throw new Error('empty completion')
  }
  return content.trim()
}

async function callGemini(
  baseUrl: string,
  apiKey: string,
  model: string,
  userMessage: string,
): Promise<string> {
  const url = `${baseUrl.replace(/\/+$/, '')}/models/${encodeURIComponent(model)}:generateContent?alt=sse`
  const response = await withTimeout(
    fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        contents: [
          { role: 'user', parts: [{ text: SYSTEM_PROMPT + '\n\n' + userMessage }] },
        ],
      }),
    }),
    AI_TIMEOUT_MS,
  )
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const text = await response.text()
  // SSE streaming: extract JSON data chunks.
  const lines = text.split('\n').filter((l) => l.startsWith('data:'))
  let content = ''
  for (const line of lines) {
    try {
      const data = JSON.parse(line.slice(5).trim())
      const parts = data?.candidates?.[0]?.content?.parts
      if (parts?.[0]?.text) content += parts[0].text
    } catch {
      // ignore partial chunks
    }
  }
  if (!content.trim()) throw new Error('empty completion')
  return content.trim()
}

async function callOllamaChat(
  url: string,
  model: string,
  userMessage: string,
): Promise<string> {
  const response = await withTimeout(
    postJson(`${url.replace(/\/+$/, '')}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userMessage },
        ],
      }),
    }),
    AI_TIMEOUT_MS,
  )
  const message = (response as { message?: { content?: string } }).message
  if (typeof message?.content !== 'string' || !message.content.trim()) {
    throw new Error('empty completion')
  }
  return message.content.trim()
}

async function callBuiltin(
  model: string,
  userMessage: string,
): Promise<string> {
  const globalAny = globalThis as unknown as Record<string, unknown>
  const fn = globalAny['__JOURNAL_SURFER_BUILTIN_SUMMARIZER__'] as
    | ((input: { system: string; user: string; model?: string }) => Promise<string>)
    | undefined
  if (typeof fn !== 'function') {
    throw new Error('builtin summarizer unavailable')
  }
  return ((await fn({ system: SYSTEM_PROMPT, user: userMessage, model }))).trim()
}

async function callEngine(
  engine: Settings['aiEngine'],
  settings: Settings,
  userMessage: string,
): Promise<{ text: string; model?: string }> {
  if (engine === 'byok') {
    const preset = AI_PRESETS[settings.aiProvider]
    const baseUrl = settings.aiBaseUrl.trim() || preset?.defaultBaseUrl || ''
    const model = settings.aiModel.trim() || preset?.defaultModel || ''
    if (!baseUrl || !model || !settings.aiApiKey.trim()) {
      throw new Error('missing AI credentials')
    }
    if (settings.aiProvider === 'gemini') {
      const text = await callGemini(baseUrl, settings.aiApiKey.trim(), model, userMessage)
      return { text, model }
    }
    const text = await callChatCompletions(baseUrl, settings.aiApiKey.trim(), model, userMessage)
    return { text, model }
  }
  if (engine === 'local') {
    return {
      text: await callOllamaChat(settings.aiLocalUrl.trim(), settings.aiLocalModel.trim(), userMessage),
      model: settings.aiLocalModel.trim(),
    }
  }
  if (engine === 'builtin') {
    return { text: await callBuiltin('', userMessage) }
  }
  throw new Error('unknown engine')
}

// ---------------------------------------------------------------------------
// IndexedDB cache (lazy, per-paper)
// ---------------------------------------------------------------------------

const AI_DB_NAME = 'journal-surfer-ai'
const AI_DB_VERSION = 1
const AI_STORE = 'summaries'

let dbPromise: Promise<IDBDatabase> | null = null

function openAiDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(AI_DB_NAME, AI_DB_VERSION)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(AI_STORE)) {
          db.createObjectStore(AI_STORE)
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error ?? new Error('indexeddb open failed'))
    })
  }
  return dbPromise
}

function summaryCacheKey(paper: Paper, mode: 'ai' | 'verbatim', model?: string): string {
  return `${paper.pmid}|${mode}|${model ?? ''}`
}

export async function getCachedAiSummary(key: string): Promise<AiSummary | undefined> {
  try {
    const db = await openAiDb()
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(AI_STORE, 'readonly')
      const req = tx.objectStore(AI_STORE).get(key)
      req.onsuccess = () => resolve(req.result as AiSummary | undefined)
      req.onerror = () => reject(req.error)
    })
  } catch {
    return undefined
  }
}

export async function setCachedAiSummary(key: string, summary: AiSummary): Promise<void> {
  try {
    const db = await openAiDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(AI_STORE, 'readwrite')
      tx.objectStore(AI_STORE).put(summary, key)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  } catch {
    // Caching is best-effort.
  }
}

export async function deleteCachedAiSummary(key: string): Promise<void> {
  try {
    const db = await openAiDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(AI_STORE, 'readwrite')
      tx.objectStore(AI_STORE).delete(key)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  } catch {
    // ignore
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export async function summarizePaper(paper: Paper, settings: Settings): Promise<AiSummary> {
  const mode = resolveSummaryMode(settings)
  if (mode === 'verbatim') {
    return { text: paper.keyExcerpt, source: 'verbatim' }
  }
  if (!isAiEngineConfigured(settings)) {
    return {
      text: paper.keyExcerpt,
      source: 'verbatim',
      unavailableReason: 'No AI engine configured',
    }
  }
  const engine = settings.aiEngine
  const model =
    engine === 'local' ? settings.aiLocalModel : engine === 'builtin' ? '' : settings.aiModel
  const key = summaryCacheKey(paper, 'ai', model || undefined)
  const cached = await getCachedAiSummary(key)
  if (cached) return cached

  try {
    // Only the active paper is summarized.
    const userMessage = paperToPromptInput(paper)
    const { text } = await callEngine(engine, settings, userMessage)
    const summary: AiSummary = { text, source: 'ai', model }
    await setCachedAiSummary(key, summary)
    return summary
  } catch (err) {
    // Graceful fallback to verbatim.
    return {
      text: paper.keyExcerpt,
      source: 'verbatim',
      unavailableReason: err instanceof Error ? err.message : 'AI request failed',
    }
  }
}

export async function testAiConnection(settings: Settings): Promise<{ ok: boolean; message?: string }> {
  if (!isAiEngineConfigured(settings)) {
    return { ok: false, message: 'Engine not configured' }
  }
  try {
    if (settings.aiEngine === 'local') {
      const url = settings.aiLocalUrl.trim()
      const tags = await withTimeout(
        (async () => {
          const res = await fetch(`${url.replace(/\/+$/, '')}/api/tags`)
          if (!res.ok) throw new Error(`HTTP ${res.status}`)
          return (await res.json()) as { models?: Array<{ name?: string }> }
        })(),
        AI_TIMEOUT_MS,
      )
      if (!Array.isArray(tags.models) || tags.models.length === 0) {
        return { ok: false, message: 'No models reported by Ollama/LM Studio' }
      }
      return { ok: true, message: `Connected (${tags.models.length} model${tags.models.length === 1 ? '' : 's'} found)` }
    }
    if (settings.aiEngine === 'byok') {
      const preset = AI_PRESETS[settings.aiProvider]
      const baseUrl = settings.aiBaseUrl.trim() || preset?.defaultBaseUrl || ''
      const model = settings.aiModel.trim() || preset?.defaultModel || ''
      if (!baseUrl || !model || !settings.aiApiKey.trim()) {
        return { ok: false, message: 'Missing base URL, API key or model' }
      }
      await callChatCompletions(baseUrl, settings.aiApiKey.trim(), model, 'Reply with the single word: ok')
      return { ok: true }
    }
    if (settings.aiEngine === 'builtin') {
      if ((globalThis as unknown as Record<string, unknown>)['__JOURNAL_SURFER_BUILTIN_SUMMARIZER__'] == null) {
        return { ok: false, message: 'Native built-in summarizer not found' }
      }
      return { ok: true }
    }
    return { ok: false, message: 'Unknown engine' }
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : 'Connection failed' }
  }
}

export async function detectLocalModels(url: string): Promise<string[]> {
  try {
    const res = await fetch(`${url.replace(/\/+$/, '')}/api/tags`)
    if (!res.ok) return []
    const data = (await res.json()) as { models?: Array<{ name?: string }> }
    return (data.models ?? []).map((m) => m.name ?? '').filter(Boolean)
  } catch {
    return []
  }
}

/** Probe for a native built-in Summarizer (global registration or Capacitor plugin). */
export async function probeBuiltinSummarizer(): Promise<boolean> {
  try {
    const globalAny = globalThis as unknown as Record<string, unknown>
    if (globalAny['__JOURNAL_SURFER_BUILTIN_SUMMARIZER__'] != null) return true
    const cap = (globalThis as unknown as { Capacitor?: unknown }).Capacitor
    if (cap && (cap as { Plugins?: Record<string, unknown> }).Plugins) {
      const plugins = (cap as { Plugins: Record<string, unknown> }).Plugins
      if (plugins['Summarizer'] != null) return true
    }
  } catch {
    // ignore
  }
  return false
}
