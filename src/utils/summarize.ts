import type { AbstractSection } from '../types'

const MIN_WORDS = 50
const MAX_WORDS = 65

/** Leading academic fluff to strip (keep the rest of the sentence). */
const LEADING_FLUFF =
  /^(?:(?:in\s+conclusion|overall|taken\s+together|collectively|importantly|notably|interestingly|to\s+(?:our\s+knowledge|date)|here(?:in)?|in\s+this\s+(?:study|trial|paper|review|work)|we\s+(?:aimed|sought|conducted|performed|investigated|evaluated|assessed|examined|hypothesized)\s+to(?:\s+\w+){0,8}|this\s+study\s+(?:aimed|sought|was\s+designed)\s+to(?:\s+\w+){0,8}|the\s+(?:present|current)\s+study\s+(?:aimed|sought|was\s+designed)\s+to(?:\s+\w+){0,8}|our\s+(?:results|findings|data)\s+(?:suggest|indicate|show|demonstrate|reveal)(?:ed)?\s+that|it\s+was\s+found\s+that)\s*[,:]?\s+)/i

/** Abbreviations whose trailing period must not end a sentence. */
const ABBREVIATION_END =
  /(?:^|[\s(])(?:et al|e\.g|i\.e|vs|v|fig|figs|dr|no|mr|mrs|ms|prof|st|ca|approx|etc|ref|vol|pg|pp|sec|min|mg|ml|kg|cm|mm|vs\.)\.$/i

/** Initials such as "J." or "M." in author citations. */
const INITIAL_END = /(?:^|[\s(])[A-Z]\.$/

/** Split into sentences without breaking on abbreviations, initials, or decimals. */
export function splitSentences(text: string): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim()
  if (!cleaned) return []

  const results: string[] = []
  let start = 0

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i]
    if (ch !== '.' && ch !== '!' && ch !== '?') continue

    // Skip decimal numbers such as 0.05 or 1.2 and ellipses.
    if (
      ch === '.' &&
      i > 0 &&
      i + 1 < cleaned.length &&
      /\d/.test(cleaned[i - 1]) &&
      /\d/.test(cleaned[i + 1])
    ) {
      continue
    }
    if (ch === '.' && cleaned[i + 1] === '.') continue

    const next = cleaned[i + 1]
    if (next && next !== ' ' && next !== '"' && next !== ')' && next !== "'") {
      continue
    }

    const prefix = cleaned.slice(start, i + 1)
    if (ch === '.' && (ABBREVIATION_END.test(prefix) || INITIAL_END.test(prefix))) {
      continue
    }

    const sentence = prefix.trim()
    if (sentence) results.push(sentence)
    start = i + 1
    while (start < cleaned.length && cleaned[start] === ' ') start++
  }

  const tail = cleaned.slice(start).trim()
  if (tail) results.push(tail)
  return results.filter((s) => s.length > 1)
}

export function wordCount(text: string): number {
  return text.trim() ? text.trim().split(/\s+/).length : 0
}

function stripBoilerplate(text: string): string {
  let out = text.trim()
  // Apply a couple of times for stacked fluff.
  for (let i = 0; i < 2; i++) {
    const next = out.replace(LEADING_FLUFF, '').trim()
    if (next === out || !next) break
    out = next
  }
  // Capitalize first char if we stripped.
  if (out && out[0] !== text.trim()[0]) {
    out = out.charAt(0).toUpperCase() + out.slice(1)
  }
  return out
}

/** Deterministic clinical-signal score: numbers, effects, significance. */
export function scoreSentence(sentence: string): number {
  let score = 0
  if (/\bn\s*=/i.test(sentence)) score += 4
  if (/%/.test(sentence)) score += 3
  if (/\bp\s*[<>]=?\s*0?\./i.test(sentence)) score += 4
  if (/\b(?:OR|HR|RR|aOR|aHR|95%\s*CI|confidence interval)\b/i.test(sentence)) {
    score += 4
  }
  if (
    /\b(?:reduced|increased|improved|decreased|associated|significant|higher|lower|effective|safe|feasible|superior|noninferior|predict|predicted|risk)\b/i.test(
      sentence,
    )
  ) {
    score += 3
  }
  if (
    /\b(?:conclusion|conclusions|suggest|suggests|indicate|indicates|demonstrate|demonstrates|support|supports|appear|appears)\b/i.test(
      sentence,
    )
  ) {
    score += 2
  }
  if (/\d/.test(sentence)) score += 1
  if (
    /\bNCT\d|\bISRCTN\b|trial registration|clinicaltrials\.gov|copyright|all rights reserved|funding|conflict of interest|ethics committee|institutional review board|informed consent|further (?:large-?scale )?(?:studies|research|trials) (?:are |is )?(?:needed|required|warranted)|warrant(?:ed|s)?\s+(?:further|confirmation)|prospectively registered/i.test(
      sentence,
    )
  ) {
    score -= 12
  }
  if (wordCount(sentence) < 6) score -= 3
  return score
}

function tidy(text: string): string {
  return text
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,;:])/g, '$1')
    .trim()
}

function finish(sentences: string[]): string {
  const parts = sentences.map(tidy).filter(Boolean)
  if (parts.length === 0) return ''
  const combined = parts.join(' ').replace(/\.{2,}/g, '.')
  return /[.!?]$/.test(combined) ? combined : `${combined}.`
}

interface ScoredSentence {
  text: string
  index: number
  category: string
  score: number
}

function normalizeCategory(section: AbstractSection): string {
  const raw = (section.nlmCategory ?? section.label ?? '').toUpperCase().trim()
  if (raw.includes('OBJECTIVE') || raw.includes('AIM') || raw.includes('PURPOSE')) {
    return 'OBJECTIVE'
  }
  if (raw.includes('BACKGROUND') || raw.includes('INTRODUCTION')) return 'BACKGROUND'
  if (raw.includes('METHOD')) return 'METHODS'
  if (raw.includes('RESULT') || raw.includes('FINDING')) return 'RESULTS'
  if (raw.includes('CONCLUSION') || raw.includes('INTERPRET')) return 'CONCLUSIONS'
  return 'UNASSIGNED'
}

function categoryBonus(category: string): number {
  switch (category) {
    case 'CONCLUSIONS':
      return 8
    case 'RESULTS':
      return 6
    case 'OBJECTIVE':
      return 3
    case 'METHODS':
      return 1
    default:
      return 0
  }
}

/** Pick whole sentences up to MAX_WORDS, then render them in original paper order. */
function selectInOrder(
  candidates: ScoredSentence[],
  priority: (s: ScoredSentence) => number,
): string {
  const ranked = [...candidates].sort(
    (a, b) => priority(b) - priority(a) || a.index - b.index,
  )
  const picked = new Set<number>()
  let count = 0

  for (const item of ranked) {
    const w = wordCount(item.text)
    if (picked.size > 0 && count + w > MAX_WORDS) continue
    picked.add(item.index)
    count += w
    if (count >= MIN_WORDS) break
  }

  // Top up in original order if the abstract sentences were short.
  if (count < MIN_WORDS) {
    for (const item of candidates) {
      if (picked.has(item.index)) continue
      const w = wordCount(item.text)
      if (count + w > MAX_WORDS + 8) continue
      picked.add(item.index)
      count += w
      if (count >= MIN_WORDS) break
    }
  }

  return finish(
    candidates.filter((item) => picked.has(item.index)).map((item) => item.text),
  )
}

export interface Summary {
  summary: string
  label: string
}

/**
 * Deterministic ~55–65 word verbatim key excerpt.
 * Never rewrites, paraphrases, or invents text: only whole sentences from PubMed.
 */
export function summarize(rawSections: AbstractSection[]): Summary {
  const sections = rawSections
    .map((s) => ({ ...s, text: tidy(s.text) }))
    .filter((s) => s.text.length > 0)

  if (sections.length === 0) {
    return {
      summary: 'Title only — no PubMed abstract indexed.',
      label: 'No abstract',
    }
  }

  const candidates: ScoredSentence[] = []
  for (const section of sections) {
    const category = normalizeCategory(section)
    for (const sentence of splitSentences(section.text)) {
      const cleaned = stripBoilerplate(sentence)
      if (!cleaned) continue
      const words = wordCount(cleaned)
      if (words < 4) continue
      candidates.push({
        text: cleaned,
        index: candidates.length,
        category,
        score: scoreSentence(cleaned),
      })
    }
  }

  if (candidates.length === 0) {
    return {
      summary: 'Title only — no PubMed abstract indexed.',
      label: 'No abstract',
    }
  }

  const isStructured =
    sections.length > 1 ||
    sections.some((s) => Boolean(s.nlmCategory) || Boolean(s.label))

  if (isStructured) {
    // Structured abstracts: CONCLUSIONS / RESULTS first, then OBJECTIVE,
    // ranked by clinical signal and returned in the abstract's original order.
    const text = selectInOrder(
      candidates,
      (s) => s.score + categoryBonus(s.category),
    )
    if (wordCount(text) >= 18) return { summary: text, label: 'Key excerpt' }
  } else {
    // Unstructured abstracts: final sentence is the takeaway, then fill with
    // highest-signal earlier sentences while preserving original sentence order.
    const last = candidates[candidates.length - 1]
    const earlier = candidates.slice(0, -1)
    const budget = MAX_WORDS - wordCount(last.text)
    const ranked = [...earlier].sort(
      (a, b) => b.score - a.score || a.index - b.index,
    )
    const picked = new Set<number>([last.index])
    let count = wordCount(last.text)

    for (const item of ranked) {
      const w = wordCount(item.text)
      if (count + w > budget + 6) continue
      picked.add(item.index)
      count += w
      if (count >= MIN_WORDS) break
    }
    if (count < MIN_WORDS) {
      for (const item of earlier) {
        if (picked.has(item.index)) continue
        const w = wordCount(item.text)
        if (count + w > MAX_WORDS + 8) continue
        picked.add(item.index)
        count += w
        if (count >= MIN_WORDS) break
      }
    }
    const text = finish(
      candidates.filter((item) => picked.has(item.index)).map((item) => item.text),
    )
    if (wordCount(text) >= 18) return { summary: text, label: 'Key excerpt' }
  }

  // Very short abstract: use it verbatim.
  const fallback = finish(candidates.map((c) => c.text))
  return {
    summary: fallback,
    label: wordCount(fallback) < 12 ? 'Short abstract' : 'Key excerpt',
  }
}
