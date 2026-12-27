import { useEffect, useRef } from 'react'
import type { Settings, TabId } from '../types'
import { IconClose, IconHome, IconSearch, IconBookmark, IconSettings, IconWave, IconShield } from './Icons'

interface Props {
  open: boolean
  onClose: () => void
  tab: TabId
  onNavigate: (tab: TabId) => void
  settings: Settings
  onSettingsChange: (patch: Partial<Settings>) => void
  onClearCache: () => void
  onRefresh: () => void
  cardsReadToday: number
  dailyGoal: number
  onToggleDailyGoal: () => void
}

const NAV: { id: TabId; label: string; icon: typeof IconHome }[] = [
  { id: 'feed', label: 'Feed', icon: IconHome },
  { id: 'search', label: 'Search', icon: IconSearch },
  { id: 'saved', label: 'Saved', icon: IconBookmark },
  { id: 'settings', label: 'Settings', icon: IconSettings },
]

export function Drawer({
  open,
  onClose,
  tab,
  onNavigate,
  settings,
  onSettingsChange,
  onClearCache,
  onRefresh,
  cardsReadToday,
  dailyGoal,
  onToggleDailyGoal,
}: Props) {
  const panelRef = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  // Swipe-left to dismiss
  useEffect(() => {
    if (!open) return
    const el = panelRef.current
    if (!el) return
    let startX = 0
    let startY = 0
    let tracking = false
    const onStart = (e: TouchEvent) => {
      const t = e.touches[0]
      startX = t.clientX
      startY = t.clientY
      tracking = true
    }
    const onMove = (e: TouchEvent) => {
      if (!tracking) return
      const t = e.touches[0]
      const dx = t.clientX - startX
      const dy = t.clientY - startY
      if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 10) {
        tracking = false
        return
      }
      if (dx < -50 && Math.abs(dx) > Math.abs(dy)) {
        tracking = false
        onClose()
      }
    }
    const onEnd = () => {
      tracking = false
    }
    el.addEventListener('touchstart', onStart, { passive: true })
    el.addEventListener('touchmove', onMove, { passive: true })
    el.addEventListener('touchend', onEnd, { passive: true })
    return () => {
      el.removeEventListener('touchstart', onStart)
      el.removeEventListener('touchmove', onMove)
      el.removeEventListener('touchend', onEnd)
    }
  }, [open, onClose])

  const goalMet = dailyGoal > 0 && cardsReadToday >= dailyGoal

  return (
    <div className={`drawer-root ${open ? 'is-open' : ''}`} aria-hidden={!open}>
      <button
        type="button"
        className="drawer-backdrop"
        aria-label="Close menu"
        tabIndex={open ? 0 : -1}
        onClick={onClose}
      />
      <aside
        id="app-drawer"
        className="drawer-panel"
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
      >
        <div className="drawer-head">
          <div className="brand">
            <span className="brand-mark">
              <IconWave size={20} />
            </span>
            <span className="brand-name">
              Journal <em>Surfer</em>
            </span>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close menu">
            <IconClose size={18} />
          </button>
        </div>

        <div className="drawer-section">
          <p className="drawer-section-label">Navigate</p>
          <nav className="drawer-nav" aria-label="Main navigation">
            {NAV.map((item) => {
              const Icon = item.icon
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`drawer-nav-item ${tab === item.id ? 'is-active' : ''}`}
                  onClick={() => {
                    onNavigate(item.id)
                    onClose()
                  }}
                >
                  <Icon size={18} />
                  <span>{item.label}</span>
                </button>
              )
            })}
          </nav>
        </div>

        <div className="drawer-section">
          <p className="drawer-section-label">Quick toggles</p>

          <div className="drawer-row">
            <div>
              <strong>Theme</strong>
              <small>Dark / OLED / Light</small>
            </div>
            <div className="segmented compact">
              {(['dark', 'oled', 'light'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  className={settings.theme === t ? 'is-active' : ''}
                  onClick={() => onSettingsChange({ theme: t })}
                >
                  {t === 'oled' ? 'OLED' : t[0].toUpperCase() + t.slice(1)}
                </button>
              ))}
            </div>
          </div>

          <div className="drawer-row">
            <div>
              <strong>Summary mode</strong>
              <small>Verbatim is the default</small>
            </div>
            <div className="segmented compact">
              <button
                type="button"
                className={settings.summaryMode === 'verbatim' ? 'is-active' : ''}
                onClick={() => onSettingsChange({ summaryMode: 'verbatim' })}
              >
                Verbatim
              </button>
              <button
                type="button"
                className={settings.summaryMode === 'ai' ? 'is-active' : ''}
                onClick={() => onSettingsChange({ summaryMode: 'ai' })}
              >
                AI
              </button>
            </div>
          </div>

          <div className="drawer-row">
            <div>
              <strong>Minimal daily read</strong>
              <small>
                {dailyGoal > 0
                  ? `${Math.min(cardsReadToday, dailyGoal)} / ${dailyGoal} papers today`
                  : 'Off — no streaks, no gamification'}
              </small>
            </div>
            <button
              type="button"
              className={`pill-button ${goalMet ? 'is-good' : ''}`}
              onClick={onToggleDailyGoal}
              aria-pressed={dailyGoal > 0}
            >
              {dailyGoal > 0 ? (goalMet ? 'Done ✓' : 'On (5)') : 'Off'}
            </button>
          </div>
        </div>

        <div className="drawer-section">
          <p className="drawer-section-label">Feed</p>
          <div className="drawer-actions">
            <button
              type="button"
              className="button-ghost"
              onClick={() => {
                onRefresh()
                onClose()
              }}
            >
              Refresh feed
            </button>
            <button
              type="button"
              className="button-ghost"
              onClick={() => {
                onClearCache()
                onClose()
              }}
            >
              Clear cache
            </button>
          </div>
        </div>

        <div className="drawer-footer">
          <p className="drawer-about">
            <IconShield size={14} />
            <span>
              <strong>About / Disclaimer.</strong> Journal Surfer shows verbatim PubMed excerpts by default.
              AI summaries are optional and only use the abstract text you choose. Not medical advice.
            </span>
          </p>
        </div>
      </aside>
    </div>
  )
}
