import type { ReactNode } from 'react'

interface Props {
  icon?: ReactNode
  title: string
  message: string
  actionLabel?: string
  onAction?: () => void
  secondaryLabel?: string
  onSecondary?: () => void
}

export function EmptyState({
  icon,
  title,
  message,
  actionLabel,
  onAction,
  secondaryLabel,
  onSecondary,
}: Props) {
  return (
    <div className="empty-state" role="status">
      {icon && <div className="empty-icon">{icon}</div>}
      <h2>{title}</h2>
      <p>{message}</p>
      {(actionLabel || secondaryLabel) && (
        <div className="empty-actions">
          {actionLabel && (
            <button type="button" className="button-primary" onClick={onAction}>
              {actionLabel}
            </button>
          )}
          {secondaryLabel && (
            <button type="button" className="button-ghost" onClick={onSecondary}>
              {secondaryLabel}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
