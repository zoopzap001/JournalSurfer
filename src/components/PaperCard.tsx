import { useMemo } from 'react'
import type { Paper, SavedArticle } from '../types'
import { extractStatChips } from '../utils/extractStats'
import {
  IconExpand,
  IconHeart,
  IconShare,
  IconSpeaker,
  IconSpeakerOff,
} from './Icons'

interface Props {
  paper: Paper
  saved?: boolean
  selected?: boolean
  selectable?: boolean
  onSelect?: (paper: Paper) => void
  onToggleSave?: (paper: Paper) => void
  onExpand?: (paper: Paper) => void
  onExport?: (paper: Paper) => void
  compact?: boolean
  summaryText?: string
  summaryLabel?: string
  isAiSummary?: boolean
  aiUnavailableReason?: string
  onToggleSummarySource?: () => void
  onListen?: (paper: Paper) => void
  listening?: boolean
  showListen?: boolean
  index?: number
  total?: number
  specialtyId?: string
  specialtyLabel?: string
}

function heroGradient(specialtyId?: string, specialtyLabel?: string): [string, string] {
  const key = `${specialtyId ?? ''} ${specialtyLabel ?? ''}`.toLowerCase()
  if (/\b(ent|otolaryng|ear|nose|throat|hearing|vestibul)\b/.test(key)) return ['#E63946', '#9F1239']
  if (/\b(cardio|heart|cv|myocard|coronary|arrhythm)\b/.test(key)) return ['#DC2626', '#7F1D1D']
  if (/\b(emerg|icu|critical|trauma|acute)\b/.test(key)) return ['#EA580C', '#9A3412']
  if (/\b(surg|operative|periop|anesth)\b/.test(key)) return ['#2563EB', '#1E3A8A']
  if (/\b(general|internal|primary|medicine)\b/.test(key)) return ['#059669', '#065F46']
  if (/\b(pediat|neonat|child)\b/.test(key)) return ['#7C3AED', '#4C1D95']
  if (/\b(neuro|brain|stroke)\b/.test(key)) return ['#0F766E', '#134E4A']
  if (/\b(onco|cancer|tumou?r)\b/.test(key)) return ['#BE185D', '#7F1D1D']
  return ['#E11D48', '#1D4ED8']
}

function journalMonogram(journal: string): string {
  const raw = (journal || '').replace(/[^A-Za-z0-9\s]/g, ' ').trim()
  if (!raw) return 'J'
  const parts = raw.split(/\s+/).filter(Boolean)
  const stop = new Set(['of', 'the', 'and', 'in', 'on', 'for', 'to', 'a', 'an', 'journal'])
  const initials = parts.filter((p) => !stop.has(p.toLowerCase())).slice(0, 4).map((p) => p[0].toUpperCase()).join('')
  return (initials || parts.slice(0, 3).map((p) => p[0].toUpperCase()).join('') || 'J').slice(0, 5)
}

function pickHeroStat(chips: { id: string; label: string; value: string }[]): { value: string; label: string } | null {
  if (chips.length === 0) return null
  const priority = ['p', 'pct', 'or', 'hr', 'rr', 'ci', 'n']
  for (const id of priority) {
    const found = chips.find((c) => c.id === id)
    if (found) return { value: found.value, label: found.label }
  }
  return { value: chips[0].value, label: chips[0].label }
}

function cleanJournalShort(name: string): string {
  return name.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim()
}

export function PaperCard({
  paper,
  saved = false,
  selected = false,
  compact = false,
  summaryText,
  summaryLabel,
  isAiSummary = false,
  aiUnavailableReason,
  onToggleSummarySource,
  onToggleSave,
  onExpand,
  onExport,
  onListen,
  listening = false,
  showListen = true,
  index = 0,
  total = 0,
  specialtyId,
  specialtyLabel,
}: Props) {
  const extra = paper as Partial<SavedArticle>
  const tagNote = [extra.tag, extra.note].filter(Boolean).join(' · ')
  const chips = useMemo(
    () => extractStatChips(paper.abstractSections?.length ? paper.abstractSections : paper.abstract),
    [paper.abstract, paper.abstractSections],
  )
  const heroStat = useMemo(() => pickHeroStat(chips), [chips])
  const blurbPills = chips.filter((c) => (heroStat ? c.value !== heroStat.value : true)).slice(0, 2)
  const summary = (summaryText ?? paper.keyExcerpt).trim()
  const label = summaryLabel ?? (isAiSummary ? 'AI summary' : paper.summaryLabel || 'Key excerpt')
  const [g1, g2] = heroGradient(specialtyId, specialtyLabel)
  const monogram = journalMonogram(paper.journal || paper.journalFull)
  const journalShort = cleanJournalShort(paper.journal || paper.journalFull)
  const year = (paper.date || '').match(/\b(19|20)\d{2}\b/)?.[0] ?? ''
  const progressPct = total > 0 ? ((index + 1) / total) * 100 : 0

  return (
    <article
      className={`paper-card surf-card ${compact ? 'paper-card-compact' : ''} ${selected ? 'is-selected' : ''}`}
      aria-label={paper.title}
    >
      <div className="surf-hero" style={{ background: `linear-gradient(135deg, ${g1} 0%, ${g2} 100%)` }}>
        <div className="surf-hero-pattern" aria-hidden="true">
          <svg viewBox="0 0 600 360" preserveAspectRatio="none">
            <defs>
              <linearGradient id={`hg-${paper.pmid}`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#fff" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#fff" stopOpacity="0" />
              </linearGradient>
            </defs>
            <circle cx="500" cy="40" r="220" fill={`url(#hg-${paper.pmid})`} />
            <circle cx="80" cy="320" r="180" fill="rgba(255,255,255,0.06)" />
            <path d="M0 260 C 120 210, 240 310, 360 250 S 540 170, 600 210" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="2" />
            <path d="M0 300 C 140 260, 260 340, 420 290 S 560 230, 600 250" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="1.5" />
          </svg>
        </div>

        <div className="surf-hero-top">
          <span className="surf-pill surf-pill-type">{paper.studyType || 'Research'}</span>
          <span className="surf-pill surf-pill-journal">
            <span className="surf-pill-journal-name">{journalShort}</span>
            {year && <span className="surf-pill-year">{year}</span>}
          </span>
        </div>

        <div className="surf-hero-center" aria-hidden="true">
          {heroStat ? (
            <div className="surf-hero-stat">
              <span className="surf-hero-stat-value">{heroStat.value}</span>
              <span className="surf-hero-stat-label">Key result</span>
            </div>
          ) : (
            <div className="surf-hero-monogram">
              <span className="surf-hero-monogram-text">{monogram}</span>
              <span className="surf-hero-monogram-sub">Evidence</span>
            </div>
          )}
        </div>

        <div className="surf-hero-wave" aria-hidden="true">
          <svg viewBox="0 0 1440 90" preserveAspectRatio="none">
            <path d="M0,50 C180,90 360,0 540,40 C720,80 900,20 1080,45 C1260,70 1380,55 1440,60 L1440,90 L0,90 Z" fill="var(--surface)" />
          </svg>
        </div>
      </div>

      <div className="surf-body">
        <div className="surf-body-main">
          <h2 className="surf-headline">{paper.title}</h2>

          <div className="surf-blurb-wrap">
            {aiUnavailableReason && !isAiSummary && (
              <span className="ai-unavailable-pill" title={aiUnavailableReason}>
                AI unavailable — showing verbatim excerpt
              </span>
            )}
            <p className="surf-blurb">{summary}</p>
          </div>

          {blurbPills.length > 0 && (
            <div className="surf-stat-pills" aria-label="Key stats">
              {blurbPills.map((chip) => (
                <span key={chip.id} className="surf-stat-pill">
                  <span className="surf-stat-pill-label">{chip.label}</span>
                  <span className="surf-stat-pill-value">{chip.value}</span>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="surf-meta-row">
          <span className="surf-author">{paper.authors || 'PubMed'}</span>
          <span className="surf-meta-dot">•</span>
          <span className="surf-meta-date">{paper.date}</span>
          <button
            type="button"
            className={`surf-mode-tag ${isAiSummary ? 'is-ai' : ''}`}
            onClick={(e) => {
              e.stopPropagation()
              onToggleSummarySource?.()
            }}
            title={isAiSummary ? 'AI summary (tap for verbatim)' : 'Key excerpt (tap to toggle)'}
          >
            {label}
          </button>
          {tagNote && <span className="surf-tag-note">{tagNote}</span>}
        </div>
      </div>

      <div className="surf-action-bar">
        {onToggleSave && (
          <button
            type="button"
            className={`surf-action ${saved ? 'is-saved' : ''}`}
            onClick={() => onToggleSave(paper)}
            aria-pressed={saved}
            aria-label={saved ? 'Remove from saved' : 'Save paper'}
            title={saved ? 'Saved' : 'Save'}
          >
            <IconHeart filled={saved} size={22} />
            <span>{saved ? 'Saved' : 'Save'}</span>
          </button>
        )}

        {showListen && onListen && (
          <button
            type="button"
            className={`surf-action ${listening ? 'is-listening' : ''}`}
            onClick={() => onListen(paper)}
            aria-pressed={listening}
            aria-label={listening ? 'Stop listening' : 'Listen'}
            title={listening ? 'Stop' : 'Listen'}
          >
            {listening ? <IconSpeakerOff size={22} /> : <IconSpeaker size={22} />}
            <span>{listening ? 'Stop' : 'Listen'}</span>
          </button>
        )}

        {onExport && (
          <button
            type="button"
            className="surf-action"
            onClick={() => onExport(paper)}
            aria-label="Share"
            title="Share"
          >
            <IconShare size={22} />
            <span>Share</span>
          </button>
        )}

        {onExpand && (
          <button
            type="button"
            className="surf-action"
            onClick={() => onExpand(paper)}
            aria-label="Full paper"
            title="Full paper & abstract"
          >
            <IconExpand size={22} />
            <span>Full Paper</span>
          </button>
        )}
      </div>

      <div className="surf-progress" aria-hidden="true">
        <div className="surf-progress-fill" style={{ width: `${progressPct}%` }} />
      </div>
      <span className="sr-only">{total > 0 ? `${index + 1} of ${total}` : ''}</span>
    </article>
  )
}
