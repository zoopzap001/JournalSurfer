/**
 * Isolated PubMed-only data layer.
 * Talks exclusively to NCBI E-utilities over plain GET requests (no custom headers),
 * batches article details into a single efetch XML call, enforces <3 req/sec,
 * respects HTTP 429 Retry-After, and caches query pages in localStorage for 30 min.
 */
import { DEFAULT_SETTINGS } from '../lib/prefs'
import type { AbstractSection, FeedQuery, Paper, PaperSource, Settings, StudyType } from '../types'
import { summarize } from '../utils/summarize'

const EUTILS = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils'
const TOOL = 'JournalSurfer'
const CACHE_KEY = 'journal-surfer.feed-cache.v1'
const CACHE_TTL = 30 * 60 * 1000
const MIN_REQUEST_GAP_MS = 380 // ~2.6 requests/sec, safely under 3/sec
const MAX_RETRIES = 2

let config: Pick<Settings, 'email' | 'apiKey'> = {
  email: DEFAULT_SETTINGS.email,
  apiKey: DEFAULT_SETTINGS.apiKey,
}

export function configurePubMed(settings: Pick<Settings, 'email' | 'apiKey'>): void {
  config = {
    email: settings.email.trim() || DEFAULT_SETTINGS.email,
    apiKey: settings.apiKey.trim(),
  }
}

const MONTHS: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
}

const MONTH_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
]

interface CacheEntry {
  ts: number
  papers: Paper[]
  hasMore: boolean
}

function readCache(): Record<string, CacheEntry> {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object') return {}
    return parsed as Record<string, CacheEntry>
  } catch {
    return {}
  }
}

function writeCache(cache: Record<string, CacheEntry>): void {
  try {
    const entries = Object.entries(cache)
      .filter(([, entry]) => Date.now() - entry.ts < CACHE_TTL)
      .sort((a, b) => b[1].ts - a[1].ts)
      .slice(0, 40)
    localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(entries)))
  } catch {
    // Cache is best-effort; never block the feed.
  }
}

export function clearFeedCache(): void {
  try {
    localStorage.removeItem(CACHE_KEY)
  } catch {
    // ignore
  }
}

export function getFeedCacheSize(): number {
  return Object.values(readCache()).filter(
    (entry) => Date.now() - entry.ts < CACHE_TTL,
  ).length
}

function cacheKey(params: FeedQuery): string {
  return [
    params.term,
    params.recency,
    params.studyFilter,
    params.freeFullText ? '1' : '0',
    params.offset,
    params.limit,
  ].join('|')
}

// ------------------------------------------------------------ rate limiting

let lastRequestAt = 0
let queue: Promise<unknown> = Promise.resolve()

function delay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'))
      return
    }
    const timer = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      window.clearTimeout(timer)
      reject(new DOMException('Aborted', 'AbortError'))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

function rateLimited<T>(task: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  const run = queue.then(async () => {
    const wait = Math.max(0, MIN_REQUEST_GAP_MS - (Date.now() - lastRequestAt))
    if (wait > 0) await delay(wait, signal)
    lastRequestAt = Date.now()
    return task()
  })
  queue = run.catch(() => undefined)
  return run
}

function retryAfterMs(header: string | null): number {
  if (!header) return 1500
  const seconds = Number(header)
  if (Number.isFinite(seconds)) {
    return Math.min(Math.max(seconds * 1000, 1000), 15000)
  }
  const date = Date.parse(header)
  if (Number.isFinite(date)) {
    return Math.min(Math.max(date - Date.now(), 1000), 15000)
  }
  return 1500
}

async function eutilsGet(
  endpoint: 'esearch.fcgi' | 'efetch.fcgi',
  params: URLSearchParams,
  signal?: AbortSignal,
): Promise<Response> {
  const url = `${EUTILS}/${endpoint}?${params.toString()}`

  return rateLimited(async () => {
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      let res: Response
      try {
        // Plain GET, no custom headers (NCBI E-utilities requirement).
        res = await fetch(url, { signal })
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') throw err
        throw new Error(
          'Could not reach PubMed. Check your connection — your saved papers still work offline.',
        )
      }

      if (res.status === 429) {
        const wait = retryAfterMs(res.headers.get('Retry-After'))
        if (attempt < MAX_RETRIES) {
          await delay(wait, signal)
          continue
        }
        throw new Error(
          'PubMed is rate-limiting requests right now. Wait a few seconds, then pull to retry.',
        )
      }
      if (!res.ok) {
        throw new Error(`PubMed returned an error (${res.status}). Please retry.`)
      }
      return res
    }
    throw new Error('PubMed is busy right now. Please retry.')
  }, signal)
}

function commonParams(): URLSearchParams {
  const params = new URLSearchParams({
    tool: TOOL,
    email: config.email || DEFAULT_SETTINGS.email,
  })
  if (config.apiKey) params.set('api_key', config.apiKey)
  return params
}

function applyRecency(params: URLSearchParams, recency: string): void {
  switch (recency) {
    case '7d':
      params.set('datetype', 'pdat')
      params.set('reldate', '7')
      break
    case '30d':
      params.set('datetype', 'pdat')
      params.set('reldate', '30')
      break
    case '90d':
      params.set('datetype', 'pdat')
      params.set('reldate', '90')
      break
    case 'year':
      params.set('datetype', 'pdat')
      params.set('reldate', '365')
      break
    default:
      break
  }
}

function studyTypeQualifier(filter: string): string | undefined {
  switch (filter) {
    case 'rct':
      return 'randomized controlled trial[pt]'
    case 'meta':
      return 'meta-analysis[pt]'
    case 'systematic':
      return 'systematic review[pt]'
    case 'review':
      return 'review[pt]'
    case 'guideline':
      return 'practice guideline[pt]'
    case 'observational':
      return 'observational study[pt]'
    case 'case':
      return 'case reports[pt]'
    default:
      return undefined
  }
}

function elementText(parent: Element, selector: string): string | undefined {
  const el = parent.querySelector(selector)
  const text = el?.textContent?.replace(/\s+/g, ' ').trim()
  return text || undefined
}

function parseMonth(raw?: string): number | undefined {
  if (!raw) return undefined
  const key = raw.trim().slice(0, 3).toLowerCase()
  if (MONTHS[key]) return MONTHS[key]
  const numeric = Number.parseInt(raw, 10)
  return Number.isFinite(numeric) && numeric >= 1 && numeric <= 12
    ? numeric
    : undefined
}

function parseDate(article: Element): { display: string; iso?: string } {
  const pubDate = article.querySelector('Journal JournalIssue PubDate')
  const articleDate = article.querySelector('ArticleDate')
  const source = articleDate ?? pubDate
  if (!source) return { display: 'Date unknown' }

  const medline = elementText(source, 'MedlineDate')
  if (medline) {
    const year = medline.match(/\b(19|20)\d{2}\b/)?.[0]
    return { display: year ?? medline, iso: year }
  }

  const year = elementText(source, 'Year')
  const month = parseMonth(elementText(source, 'Month'))
  const day = Number.parseInt(elementText(source, 'Day') ?? '', 10)

  if (!year) return { display: 'Date unknown' }
  if (!month) return { display: year, iso: year }

  const monthName = MONTH_SHORT[month - 1]
  if (!Number.isFinite(day)) {
    return {
      display: `${monthName} ${year}`,
      iso: `${year}-${String(month).padStart(2, '0')}`,
    }
  }
  return {
    display: `${monthName} ${day}, ${year}`,
    iso: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
  }
}

function authorName(author: Element): string | undefined {
  const collective = elementText(author, 'CollectiveName')
  if (collective) return collective
  const last = elementText(author, 'LastName')
  if (!last) return undefined
  const foreName = elementText(author, 'ForeName')
  const initials = elementText(author, 'Initials')
  return foreName ? `${foreName} ${last}` : [last, initials].filter(Boolean).join(' ')
}

function formatAuthors(article: Element): { short: string; full: string } {
  const authors = [...article.querySelectorAll('AuthorList > Author')]
    .map(authorName)
    .filter((name): name is string => Boolean(name))

  if (authors.length === 0) {
    return { short: 'Authors not listed', full: 'Authors not listed' }
  }
  const first = authors[0]
  const firstShort = first.length > 34 ? `${first.slice(0, 34)}…` : first
  return {
    short: authors.length > 1 ? `${firstShort} et al.` : firstShort,
    full: authors.join('; '),
  }
}

function detectStudyType(
  pubTypes: string[],
  title: string,
  abstract: string,
): StudyType {
  const haystack = pubTypes.join(' | ').toLowerCase()
  const has = (needle: string) => haystack.includes(needle)
  const titleAndAbstract = `${title} ${abstract}`

  if (has('meta-analysis')) return 'Meta-Analysis'
  if (
    has('systematic review') ||
    (has('review') && /systematic review/i.test(titleAndAbstract))
  ) {
    return 'Systematic Review'
  }
  if (
    has('randomized controlled trial') ||
    /\brandomi[sz]ed\b.{0,60}\btrial\b/i.test(title)
  ) {
    return 'RCT'
  }
  if (has('guideline')) return 'Guideline'
  if (has('review')) return 'Review'
  if (has('case reports')) return 'Case Report'
  if (has('clinical trial')) return 'Trial'
  if (has('observational study')) return 'Observational'
  return 'Research'
}

function parseArticle(article: Element): Paper | null {
  const pmid = elementText(article, 'MedlineCitation > PMID')
  const title = elementText(article, 'Article > ArticleTitle')
  if (!pmid || !title) return null

  const journalFull = elementText(article, 'Journal > Title') ?? 'PubMed journal'
  const journal = elementText(article, 'Journal > ISOAbbreviation') ?? journalFull
  const date = parseDate(article)
  const authors = formatAuthors(article)

  const abstractEl = article.querySelector('MedlineCitation > Article > Abstract')
  const abstractSections: AbstractSection[] = abstractEl
    ? [...abstractEl.querySelectorAll('AbstractText')]
        .map((el) => ({
          label: el.getAttribute('Label') ?? undefined,
          nlmCategory: el.getAttribute('NlmCategory') ?? undefined,
          text: (el.textContent ?? '').replace(/\s+/g, ' ').trim(),
        }))
        .filter((s) => s.text.length > 0)
    : []
  const abstract = abstractSections.map((s) => s.text).join(' ')
  const { summary, label } = summarize(abstractSections)

  const pubTypes = [...article.querySelectorAll('PublicationTypeList > PublicationType')]
    .map((el) => el.textContent?.trim() ?? '')
    .filter(Boolean)
  const studyType = detectStudyType(pubTypes, title, abstract)

  const articleIds = [...article.querySelectorAll('ArticleIdList > ArticleId')]
  const doi = articleIds.find((el) => el.getAttribute('IdType') === 'doi')
    ?.textContent?.trim()
  const pmcId = articleIds.find((el) => el.getAttribute('IdType') === 'pmc')
    ?.textContent?.trim()
  const freeFullText =
    Boolean(pmcId) ||
    [...article.querySelectorAll('LinkName')].some((el) =>
      /free full text/i.test(el.textContent ?? ''),
    )

  return {
    id: `pubmed:${pmid}`,
    source: 'PubMed',
    pmid,
    title,
    authors: authors.short,
    authorsFull: authors.full,
    journal,
    journalFull,
    date: date.display,
    dateISO: date.iso,
    abstract,
    abstractSections,
    keyExcerpt: summary,
    summaryLabel: label,
    studyType,
    doi,
    url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`,
    freeFullText,
  }
}

export async function fetchPubMed(
  params: FeedQuery,
): Promise<{ papers: Paper[]; hasMore: boolean; fromCache?: boolean }> {
  const { term, recency, studyFilter, freeFullText, offset, limit, signal, forceRefresh } =
    params
  const key = cacheKey(params)
  const cache = readCache()
  const cached = cache[key]
  if (!forceRefresh && cached && Date.now() - cached.ts < CACHE_TTL) {
    return { papers: cached.papers, hasMore: cached.hasMore, fromCache: true }
  }

  const terms = [term]
  const typeTerm = studyTypeQualifier(studyFilter)
  if (typeTerm) terms.push(typeTerm)
  if (freeFullText) terms.push('free full text[sb]')

  const search = commonParams()
  search.set('db', 'pubmed')
  search.set('term', terms.join(' AND '))
  search.set('retmode', 'json')
  search.set('retmax', String(limit))
  search.set('retstart', String(offset))
  search.set('sort', 'pub_date')
  applyRecency(search, recency)

  const searchRes = await eutilsGet('esearch.fcgi', search, signal)
  let searchJson: { esearchresult?: { idlist?: string[]; count?: string } }
  try {
    searchJson = (await searchRes.json()) as typeof searchJson
  } catch {
    throw new Error('PubMed returned an unreadable search response. Please retry.')
  }
  const ids = searchJson.esearchresult?.idlist ?? []
  const total = Number.parseInt(searchJson.esearchresult?.count ?? '0', 10)
  if (ids.length === 0) {
    const empty = { papers: [], hasMore: false }
    cache[key] = { ts: Date.now(), ...empty }
    writeCache(cache)
    return empty
  }

  // One batched efetch XML for the entire page of PMIDs.
  const fetchParams = commonParams()
  fetchParams.set('db', 'pubmed')
  fetchParams.set('id', ids.join(','))
  fetchParams.set('retmode', 'xml')
  fetchParams.set('rettype', 'abstract')

  const fetchRes = await eutilsGet('efetch.fcgi', fetchParams, signal)
  const xml = await fetchRes.text()
  const doc = new DOMParser().parseFromString(xml, 'text/xml')
  if (doc.querySelector('parsererror')) {
    throw new Error('PubMed returned an unreadable response. Please retry.')
  }

  const byPmid = new Map<string, Paper>()
  for (const el of doc.querySelectorAll('PubmedArticle')) {
    const paper = parseArticle(el)
    if (paper) byPmid.set(paper.pmid, paper)
  }
  const papers = ids
    .map((id) => byPmid.get(id))
    .filter((p): p is Paper => Boolean(p))
  const hasMore = offset + ids.length < total

  cache[key] = { ts: Date.now(), papers, hasMore }
  writeCache(cache)
  return { papers, hasMore }
}

export const pubmedSource: PaperSource = {
  id: 'pubmed',
  label: 'PubMed',
  fetchPapers: fetchPubMed,
}
