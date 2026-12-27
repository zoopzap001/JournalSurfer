import { useEffect, useRef, type ReactNode } from 'react'
import { IconClose } from './Icons'

interface Props {
  title?: string
  subtitle?: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  className?: string
  labelledBy?: string
}

export function Sheet({
  title,
  subtitle,
  onClose,
  children,
  footer,
  className = '',
  labelledBy,
}: Props) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null
    closeRef.current?.focus()
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCloseRef.current()
      }
    }
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('keydown', handleKey)
      previouslyFocused?.focus?.()
    }
  }, [])

  return (
    <div className="sheet-overlay" onClick={onClose}>
      <section
        className={`sheet ${className}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        aria-labelledby={labelledBy}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="sheet-handle" aria-hidden />
        <button
          ref={closeRef}
          type="button"
          className="icon-button sheet-close"
          onClick={onClose}
          aria-label="Close"
        >
          <IconClose />
        </button>
        {(title || subtitle) && (
          <header className="sheet-header">
            {title && <h2 id={labelledBy}>{title}</h2>}
            {subtitle && <p className="sheet-subtitle">{subtitle}</p>}
          </header>
        )}
        <div className="sheet-body">{children}</div>
        {footer && <footer className="sheet-actions">{footer}</footer>}
      </section>
    </div>
  )
}
