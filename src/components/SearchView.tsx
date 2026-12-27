import type { ComponentProps, Ref, FormEvent } from 'react'
import { IconClock, IconClose, IconSearch, IconTrash } from './Icons'
import { PaperDeck, type PaperDeckHandle } from './PaperDeck'
import type { SelectField } from './FeedView'

interface Props {
  draft: string
  onDraftChange: (value: string) => void
  activeQuery: string
  onSearch: (term: string) => void
  onClearSearch: () => void
  recentSearches: string[]
  onClearRecent: () => void
  recencyLabel: string
  studyLabel: string
  freeFullText: boolean
  onToggleFreeFullText: () => void
  onOpenSelect: (field: SelectField, rect: DOMRect) => void
  deck: ComponentProps<typeof PaperDeck>
  deckRef: Ref<PaperDeckHandle>
}

const EXAMPLES = [
  'semaglutide[Title/Abstract] AND cardiovascular',
  '("deep learning"[MeSH Terms]) AND radiology',
  'atrial fibrillation AND anticoagulation',
]

export function SearchView({
  draft,
  onDraftChange,
  activeQuery,
  onSearch,
  onClearSearch,
  recentSearches,
  onClearRecent,
  recencyLabel,
  studyLabel,
  freeFullText,
  onToggleFreeFullText,
  onOpenSelect,
  deck,
  deckRef,
}: Props) {
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const trimmed = draft.trim()
    if (trimmed) onSearch(trimmed)
  }

  return (
    <div className="view-stack">
      <div className="search-panel">
        <form className="search-form" onSubmit={submit} role="search">
          <IconSearch size={17} />
          <input
            value={draft}
            onChange={(e) => onDraftChange(e.target.value)}
            placeholder="Keyword, author, or MeSH term…"
            aria-label="Search PubMed"
            autoComplete="off"
            spellCheck={false}
          />
          {draft && (
            <button
              type="button"
              className="icon-button icon-button-sm"
              onClick={() => onDraftChange('')}
              aria-label="Clear input"
            >
              <IconClose size={13} />
            </button>
          )}
          <button type="submit" className="button-primary search-submit">
            Search
          </button>
        </form>

        {!activeQuery && (
          <div className="search-discover">
            <div className="search-discover-head">
              <span className="field-label">Recent searches</span>
              {recentSearches.length > 0 && (
                <button
                  type="button"
                  className="text-button"
                  onClick={onClearRecent}
                >
                  <IconTrash size={13} /> Clear
                </button>
              )}
            </div>

            {recentSearches.length > 0 ? (
              <div className="recent-list">
                {recentSearches.map((term) => (
                  <button
                    key={term}
                    type="button"
                    className="recent-row"
                    onClick={() => {
                      onDraftChange(term)
                      onSearch(term)
                    }}
                  >
                    <IconClock size={14} />
                    <span>{term}</span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="search-hint">
                Search PubMed directly — keywords, authors, or MeSH terms like{' '}
                <code>diabetes mellitus[MeSH Terms]</code>.
              </p>
            )}

            <span className="field-label">Try a query</span>
            <div className="recent-list">
              {EXAMPLES.map((term) => (
                <button
                  key={term}
                  type="button"
                  className="recent-row"
                  onClick={() => {
                    onDraftChange(term)
                    onSearch(term)
                  }}
                >
                  <IconSearch size={14} />
                  <span>{term}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {activeQuery && (
          <div className="search-active-bar">
            <span className="active-query-label">
              Query: <strong>{activeQuery}</strong>
            </span>
            <button
              type="button"
              className="text-button"
              onClick={onClearSearch}
            >
              <IconClose size={13} /> Clear results
            </button>
            <div className="search-filters">
              <button
                type="button"
                className="mini-filter"
                onClick={(e) => onOpenSelect('recency', e.currentTarget.getBoundingClientRect())}
              >
                <IconClock size={13} /> {recencyLabel}
              </button>
              <button
                type="button"
                className="mini-filter"
                onClick={(e) => onOpenSelect('study', e.currentTarget.getBoundingClientRect())}
              >
                {studyLabel}
              </button>
              <button
                type="button"
                className={`mini-filter ${freeFullText ? 'is-active' : ''}`}
                onClick={onToggleFreeFullText}
                aria-pressed={freeFullText}
              >
                Free full text {freeFullText ? 'on' : ''}
              </button>
            </div>
          </div>
        )}
      </div>

      {activeQuery && <PaperDeck ref={deckRef} {...deck} />}
    </div>
  )
}
