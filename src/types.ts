export type StudyType =
  | 'Meta-Analysis'
  | 'Systematic Review'
  | 'RCT'
  | 'Review'
  | 'Case Report'
  | 'Trial'
  | 'Guideline'
  | 'Observational'
  | 'Research'

export interface AbstractSection {
  label?: string
  nlmCategory?: string
  text: string
}

export interface Paper {
  /** Stable id, namespaced by source (e.g. "pubmed:12345678"). */
  id: string
  source: 'PubMed'
  pmid: string
  title: string
  /** Short display form: "FirstAuthor et al." */
  authors: string
  /** Full author list for citations and exports. */
  authorsFull: string
  journal: string
  journalFull: string
  date: string
  dateISO?: string
  abstract: string
  abstractSections: AbstractSection[]
  /** Verbatim ~55–65 word key excerpt, never AI-rewritten. */
  keyExcerpt: string
  summaryLabel: string
  studyType: StudyType
  doi?: string
  url: string
  freeFullText?: boolean
}

export interface SavedArticle extends Paper {
  savedAt: number
  tag: string
  note: string
}

export interface FeedQuery {
  term: string
  recency: string
  studyFilter: string
  freeFullText: boolean
  offset: number
  limit: number
  signal?: AbortSignal
  forceRefresh?: boolean
}

export interface PaperSource {
  id: 'pubmed'
  label: string
  fetchPapers: (
    params: FeedQuery,
  ) => Promise<{ papers: Paper[]; hasMore: boolean; fromCache?: boolean }>
}

export type ThemeName = 'dark' | 'oled' | 'light'
export type SummaryMode = 'verbatim' | 'ai'
export type AiEngineMode = 'off' | 'byok' | 'local' | 'builtin'
export type AiProviderId = 'openai' | 'gemini' | 'groq' | 'openrouter' | 'custom'

export interface Settings {
  theme: ThemeName
  defaultSpecialty: string
  email: string
  apiKey: string
  /** Summary engine selection: 'verbatim' (default, recommended) or 'ai'. */
  summaryMode: SummaryMode
  /** Which optional AI engine is configured (off by default). */
  aiEngine: AiEngineMode
  aiProvider: AiProviderId
  aiBaseUrl: string
  aiApiKey: string
  aiModel: string
  aiLocalUrl: string
  aiLocalModel: string
  /** Built-in native Summarizer availability probe result. */
  aiBuiltinAvailable: boolean | null
  /** Share config (phase 4). */
  shareSignature: boolean
  appShareUrl: string
}

export type TabId = 'feed' | 'search' | 'saved' | 'settings'
