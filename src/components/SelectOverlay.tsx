import { useEffect, useRef } from 'react'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { IconCheck, IconClose } from './Icons'
import { Sheet } from './Sheet'

export interface SelectOption {
  id: string
  label: string
  hint?: string
}

interface Props {
  title: string
  options: SelectOption[]
  value: string
  anchor?: DOMRect | null
  onSelect: (id: string) => void
  onClose: () => void
}

export function SelectOverlay({
  title,
  options,
  value,
  anchor,
  onSelect,
  onClose,
}: Props) {
  const isWide = useMediaQuery('(min-width: 900px)')
  const panelRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCloseRef.current()
      }
    }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [])

  const list = (
    <div className="option-list" role="listbox" aria-label={title}>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          role="option"
          aria-selected={option.id === value}
          className={`option-item ${option.id === value ? 'is-selected' : ''}`}
          onClick={() => {
            onSelect(option.id)
            onClose()
          }}
        >
          <span className="option-label">
            <span>{option.label}</span>
            {option.hint && <small>{option.hint}</small>}
          </span>
          {option.id === value && <IconCheck size={16} />}
        </button>
      ))}
    </div>
  )

  if (isWide && anchor) {
    const top = Math.min(
      Math.max(anchor.bottom + 8, 12),
      window.innerHeight - Math.min(options.length * 54 + 56, 420) - 12,
    )
    const left = Math.min(
      Math.max(anchor.left, 12),
      Math.max(12, window.innerWidth - 290),
    )
    return (
      <div className="dropdown-overlay" onClick={onClose}>
        <div
          ref={panelRef}
          className="dropdown-popover"
          style={{ top, left }}
          role="dialog"
          aria-label={title}
          onClick={(event) => event.stopPropagation()}
        >
          <div className="dropdown-head">
            <span>{title}</span>
            <button
              type="button"
              className="icon-button icon-button-sm"
              onClick={onClose}
              aria-label="Close"
            >
              <IconClose size={14} />
            </button>
          </div>
          {list}
        </div>
      </div>
    )
  }

  return (
    <Sheet title={title} onClose={onClose} className="select-sheet">
      {list}
    </Sheet>
  )
}
