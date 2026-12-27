import type { ComponentProps, Ref } from 'react'
import {
  IconCheck,
  IconChevronDown,
  IconClock,
  IconSliders,
} from './Icons'
import { PaperDeck, type PaperDeckHandle } from './PaperDeck'

export type SelectField = 'specialty' | 'recency' | 'study' | 'savedFilter'

interface Props {
  specialtyLabel: string
  recencyLabel: string
  studyLabel: string
  freeFullText: boolean
  onOpenSelect: (field: SelectField, rect: DOMRect) => void
  onToggleFreeFullText: () => void
  deck: ComponentProps<typeof PaperDeck>
  deckRef: Ref<PaperDeckHandle>
}

function SelectTrigger({
  label,
  value,
  icon,
  onClick,
}: {
  label: string
  value: string
  icon?: React.ReactNode
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void
}) {
  return (
    <button
      type="button"
      className="select-trigger"
      onClick={(e) => onClick(e)}
      aria-label={`${label}: ${value}. Change ${label.toLowerCase()}`}
    >
      {icon}
      <span className="select-trigger-text">
        <small>{label}</small>
        <strong>{value}</strong>
      </span>
      <IconChevronDown size={14} />
    </button>
  )
}

export function FeedView({
  specialtyLabel,
  recencyLabel,
  studyLabel,
  freeFullText,
  onOpenSelect,
  onToggleFreeFullText,
  deck,
  deckRef,
}: Props) {
  const open = (field: SelectField) => (e: React.MouseEvent<HTMLButtonElement>) => {
    onOpenSelect(field, e.currentTarget.getBoundingClientRect())
  }

  return (
    <div className="view-stack">
      <div className="filter-bar">
        <SelectTrigger
          label="Specialty"
          value={specialtyLabel}
          icon={<IconSliders size={15} />}
          onClick={open('specialty')}
        />
        <SelectTrigger
          label="Recency"
          value={recencyLabel}
          icon={<IconClock size={15} />}
          onClick={open('recency')}
        />
        <SelectTrigger
          label="Study"
          value={studyLabel}
          onClick={open('study')}
        />
        <button
          type="button"
          className={`select-trigger fft-trigger ${freeFullText ? 'is-active' : ''}`}
          onClick={onToggleFreeFullText}
          aria-pressed={freeFullText}
          title="Free full text only"
        >
          <span className="select-trigger-text">
            <small>Free full text</small>
            <strong>{freeFullText ? 'On' : 'Any'}</strong>
          </span>
          {freeFullText ? <IconCheck size={15} /> : <IconChevronDown size={14} />}
        </button>
      </div>

      <PaperDeck ref={deckRef} {...deck} />
    </div>
  )
}
