import { useState } from 'react'
import type { SavedArticle } from '../types'
import { IconBookmark, IconTrash } from './Icons'
import { Sheet } from './Sheet'

interface Props {
  article: SavedArticle
  onSave: (tag: string, note: string) => void
  onDelete: () => void
  onClose: () => void
}

export function TagNoteSheet({ article, onSave, onDelete, onClose }: Props) {
  const [tag, setTag] = useState(article.tag)
  const [note, setNote] = useState(article.note)
  const [confirmDelete, setConfirmDelete] = useState(false)

  return (
    <Sheet
      title="Tag & note"
      subtitle={`PMID ${article.pmid} · stored on this device`}
      onClose={onClose}
      className="tag-sheet"
      footer={
        <>
          <button
            type="button"
            className="action is-saved"
            onClick={() => {
              onSave(tag.trim(), note.trim())
              onClose()
            }}
          >
            <IconBookmark filled />
            <span>Save details</span>
          </button>
          <button
            type="button"
            className="action danger"
            onClick={() => {
              if (confirmDelete) {
                onDelete()
                onClose()
              } else {
                setConfirmDelete(true)
              }
            }}
          >
            <IconTrash />
            <span>{confirmDelete ? 'Confirm remove' : 'Remove'}</span>
          </button>
        </>
      }
    >
      <label className="field">
        <span className="field-label">Tag</span>
        <input
          type="text"
          value={tag}
          onChange={(e) => setTag(e.target.value)}
          placeholder="e.g. Cardiology, Journal club"
          maxLength={48}
        />
      </label>
      <label className="field">
        <span className="field-label">Note</span>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Why you saved it, key takeaway, discussion points…"
          rows={5}
          maxLength={2000}
        />
      </label>
      <p className="field-hint">Included in CSV, PDF, and copied citations.</p>
    </Sheet>
  )
}
