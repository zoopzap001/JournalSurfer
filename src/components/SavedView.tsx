import { useMemo, useState } from 'react'
import type { SavedArticle } from '../types'
import { EmptyState } from './EmptyState'
import {
  IconBookmark,
  IconCheckSquare,
  IconClose,
  IconSearch,
  IconShare,
  IconSquare,
  IconTag,
} from './Icons'
import { PaperCard } from './PaperCard'

interface Props {
  saved: SavedArticle[]
  filter: string
  filterLabel: string
  onOpenFilter: (rect: DOMRect) => void
  onToggleSave: (paper: SavedArticle) => void
  onExpand: (paper: SavedArticle) => void
  onEditMeta: (article: SavedArticle) => void
  onExport: (papers: SavedArticle[]) => void
  onGoFeed: () => void
}

export function SavedView({
  saved,
  filter,
  filterLabel,
  onOpenFilter,
  onToggleSave,
  onExpand,
  onEditMeta,
  onExport,
  onGoFeed,
}: Props) {
  const [query, setQuery] = useState('')
  const [selectMode, setSelectMode] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return saved.filter((a) => {
      if (filter === 'rct' && a.studyType !== 'RCT') return false
      if (filter === 'meta' && a.studyType !== 'Meta-Analysis') return false
      if (
        filter === 'review' &&
        a.studyType !== 'Review' &&
        a.studyType !== 'Systematic Review'
      ) {
        return false
      }
      if (filter === 'tagged' && !a.tag.trim()) return false
      if (filter === 'noted' && !a.note.trim()) return false
      if (!q) return true
      return [
        a.title,
        a.authors,
        a.authorsFull,
        a.journal,
        a.journalFull,
        a.pmid,
        a.tag,
        a.note,
        a.keyExcerpt,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q)
    })
  }, [filter, query, saved])

  const toggleSelected = (pmid: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(pmid)) next.delete(pmid)
      else next.add(pmid)
      return next
    })
  }

  const selectedArticles = filtered.filter((a) => selected.has(a.pmid))

  return (
    <div className="saved-view-scroll">
      <div className="saved-inner">
        <div className="saved-head">
          <div>
            <h2>Saved vault</h2>
            <p>Stored offline in IndexedDB on this device.</p>
          </div>
          <span className="saved-count">
            {saved.length} {saved.length === 1 ? 'paper' : 'papers'}
          </span>
        </div>

        {saved.length === 0 ? (
          <EmptyState
            icon={<IconBookmark size={26} />}
            title="Nothing saved yet"
            message="Save any paper from the feed or search results — it stays here offline, with tags and notes."
            actionLabel="Surf papers"
            onAction={onGoFeed}
          />
        ) : (
          <>
            <div className="saved-controls">
              <div className="saved-search">
                <IconSearch size={15} />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter saved papers, tags, notes…"
                  aria-label="Filter saved papers"
                />
                {query && (
                  <button
                    type="button"
                    className="icon-button icon-button-sm"
                    onClick={() => setQuery('')}
                    aria-label="Clear filter"
                  >
                    <IconClose size={12} />
                  </button>
                )}
              </div>
              <button
                type="button"
                className="mini-filter"
                onClick={(e) => onOpenFilter(e.currentTarget.getBoundingClientRect())}
              >
                {filterLabel}
              </button>
              <button
                type="button"
                className={`mini-filter ${selectMode ? 'is-active' : ''}`}
                onClick={() => {
                  setSelectMode((v) => !v)
                  setSelected(new Set())
                }}
              >
                {selectMode ? <IconCheckSquare size={14} /> : <IconSquare size={14} />}
                {selectMode ? 'Selecting' : 'Select'}
              </button>
            </div>

            {filtered.length === 0 ? (
              <EmptyState
                icon={<IconSearch size={26} />}
                title="No matching papers"
                message="Try a different keyword or filter."
                actionLabel="Clear filter"
                onAction={() => {
                  setQuery('')
                }}
              />
            ) : (
              <div className="saved-list">
                {filtered.map((article) => (
                  <div key={article.pmid} className="saved-item">
                    <PaperCard
                      paper={article}
                      saved
                      selectable={selectMode}
                      selected={selected.has(article.pmid)}
                      onSelect={() => toggleSelected(article.pmid)}
                      onToggleSave={() => onToggleSave(article)}
                      onExpand={() => onExpand(article)}
                      onExport={() => onExport([article])}
                    />
                    <button
                      type="button"
                      className="saved-meta-button"
                      onClick={() => onEditMeta(article)}
                    >
                      <IconTag size={13} />
                      <span>
                        {article.tag || article.note
                          ? `${article.tag || 'No tag'} · ${article.note || 'No note'}`
                          : 'Add tag or note'}
                      </span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {selectMode && filtered.length > 0 && (
        <div className="select-bar">
          <span>
            {selected.size} selected
          </span>
          <div className="select-bar-actions">
            <button
              type="button"
              className="text-button"
              onClick={() =>
                setSelected(
                  selected.size === filtered.length
                    ? new Set()
                    : new Set(filtered.map((a) => a.pmid)),
                )
              }
            >
              {selected.size === filtered.length ? 'Deselect all' : 'Select all'}
            </button>
            <button
              type="button"
              className="button-primary"
              disabled={selected.size === 0}
              onClick={() => onExport(selectedArticles)}
            >
              <IconShare size={15} />
              Export
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
