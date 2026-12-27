import { TOPICS } from '../data/topics'
import type { Settings } from '../types'

const SETTINGS_KEY = 'journal-surfer.settings.v1'
const RECENT_KEY = 'journal-surfer.recent.v1'

const THEME_VALUES = ['dark', 'oled', 'light'] as const
const SUMMARY_MODES = ['verbatim', 'ai'] as const
const AI_ENGINES = ['off', 'byok', 'local', 'builtin'] as const
const AI_PROVIDERS = ['openai', 'gemini', 'groq', 'openrouter', 'custom'] as const

export const DEFAULT_SETTINGS: Settings = {
  theme: 'dark',
  defaultSpecialty: TOPICS[0].id,
  email: 'developer@example.com',
  apiKey: '',
  summaryMode: 'verbatim',
  aiEngine: 'off',
  aiProvider: 'openai',
  aiBaseUrl: '',
  aiApiKey: '',
  aiModel: '',
  aiLocalUrl: 'http://localhost:11434',
  aiLocalModel: 'llama3',
  aiBuiltinAvailable: null,
  shareSignature: true,
  appShareUrl: '',
}

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (!raw) return { ...DEFAULT_SETTINGS }
    const parsed = JSON.parse(raw) as Partial<Settings>
    const isTheme = (v: unknown): v is Settings['theme'] =>
      typeof v === 'string' && (THEME_VALUES as readonly string[]).includes(v)
    const isSummaryMode = (v: unknown): v is Settings['summaryMode'] =>
      typeof v === 'string' && (SUMMARY_MODES as readonly string[]).includes(v)
    const isAiEngine = (v: unknown): v is Settings['aiEngine'] =>
      typeof v === 'string' && (AI_ENGINES as readonly string[]).includes(v)
    const isAiProvider = (v: unknown): v is Settings['aiProvider'] =>
      typeof v === 'string' && (AI_PROVIDERS as readonly string[]).includes(v)
    return {
      theme: isTheme(parsed.theme) ? parsed.theme : 'dark',
      defaultSpecialty:
        typeof parsed.defaultSpecialty === 'string'
          ? parsed.defaultSpecialty
          : DEFAULT_SETTINGS.defaultSpecialty,
      email:
        typeof parsed.email === 'string' && parsed.email.trim()
          ? parsed.email.trim()
          : DEFAULT_SETTINGS.email,
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : '',
      summaryMode: isSummaryMode(parsed.summaryMode) ? parsed.summaryMode : 'verbatim',
      aiEngine: isAiEngine(parsed.aiEngine) ? parsed.aiEngine : 'off',
      aiProvider: isAiProvider(parsed.aiProvider) ? parsed.aiProvider : 'openai',
      aiBaseUrl: typeof parsed.aiBaseUrl === 'string' ? parsed.aiBaseUrl.trim() : '',
      aiApiKey: typeof parsed.aiApiKey === 'string' ? parsed.aiApiKey.trim() : '',
      aiModel: typeof parsed.aiModel === 'string' ? parsed.aiModel.trim() : '',
      aiLocalUrl:
        typeof parsed.aiLocalUrl === 'string' && parsed.aiLocalUrl.trim()
          ? parsed.aiLocalUrl.trim()
          : 'http://localhost:11434',
      aiLocalModel:
        typeof parsed.aiLocalModel === 'string' ? parsed.aiLocalModel.trim() : 'llama3',
      aiBuiltinAvailable: typeof parsed.aiBuiltinAvailable === 'boolean' ? parsed.aiBuiltinAvailable : null,
      shareSignature: typeof parsed.shareSignature === 'boolean' ? parsed.shareSignature : true,
      appShareUrl: '',
    }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
  } catch {
    // Preferences are best-effort.
  }
}

export function loadRecentSearches(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter((v): v is string => typeof v === 'string').slice(0, 12)
  } catch {
    return []
  }
}

export function saveRecentSearches(terms: string[]): void {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(terms.slice(0, 12)))
  } catch {
    // ignore
  }
}
