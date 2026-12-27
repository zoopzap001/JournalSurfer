import type { Paper } from '../types'
import { studyTint } from '../lib/studyTint'
import { IconBookmark, IconExternal, IconShare, IconTag } from './Icons'
import { Sheet } from './Sheet'

interface Props {
  paper: Paper | null
  saved: boolean
  onClose: () => void
  onToggleSave: (paper: Paper) => void
  onExport: (paper: Paper) => void
  onEditMeta?: (paper: Paper) => void
}

export function AbstractSheet({
  paper,
  saved,
  onClose,
  onToggleSave,
  onExport,
  onEditMeta,
}: Props) {
  if (!paper) return null
  const tint = studyTint(paper.studyType)

  return (
    <Sheet
      onClose={onClose}
      labelledBy="sheet-title"
      footer={
        <>
          <button
            type="button"
            className={`action ${saved ? 'is-saved' : ''}`}
            onClick={() => onToggleSave(paper)}
            aria-pressed={saved}
          >
            <IconBookmark filled={saved} />
            <span>{saved ? 'Saved' : 'Save'}</span>
          </button>
          {saved && onEditMeta && (
            <button
              type="button"
              className="action"
              onClick={() => onEditMeta(paper)}
              title="Edit tag and note"
            >
              <IconTag />
              <span>Tag / Note</span>
            </button>
          )}
          <a className="action" href={paper.url} target="_blank" rel="noreferrer">
            <IconExternal />
            <span>Open on PubMed</span>
          </a>
          <button
            type="button"
            className="action"
            onClick={() => onExport(paper)}
          >
            <IconShare />
            <span>Share / Export</span>
          </button>
        </>
      }
    >
      <div className="sheet-meta">
        <span className="source-badge">
          <span className="source-dot" />
          {paper.source}
        </span>
        <span className="journal">{paper.journalFull || paper.journal}</span>
        <span className="meta-dot">·</span>
        <span>{paper.date}</span>
        <span className={`type-pill type-${tint}`}>{paper.studyType}</span>
      </div>
      <h2 id="sheet-title" className="sheet-title">
        {paper.title}
      </h2>
      <div className="sheet-submeta">
        <span>{paper.authorsFull || paper.authors}</span>
        <span className="meta-sep" />
        <span className="pmid">PMID {paper.pmid}</span>
        {paper.doi && <span className="doi">DOI {paper.doi}</span>}
      </div>

      <div className="sheet-divider" />

      <span className="summary-kicker">
        <span className="kicker-dot" />
        Key excerpt · verbatim
      </span>
      <p className="sheet-excerpt">{paper.keyExcerpt}</p>

      <div className="sheet-divider" />

      <span className="summary-kicker">
        <span className="kicker-dot" />
        Full abstract
      </span>
      {paper.abstractSections.length > 0 ? (
        paper.abstractSections.map((section, index) => (
          <div
            className="abstract-section"
            key={`${section.nlmCategory ?? section.label ?? 'text'}-${index}`}
          >
            {(section.label || section.nlmCategory) && (
              <h3>{section.label || section.nlmCategory}</h3>
            )}
            <p>{section.text}</p>
          </div>
        ))
      ) : (
        <p className="abstract-section">
          No abstract is indexed for this paper on PubMed. Open it on PubMed to
          read the full record.
        </p>
      )}
    </Sheet>
  )
}
