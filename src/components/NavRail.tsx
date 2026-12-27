import type { ReactNode } from 'react'
import type { TabId } from '../types'
import {
  IconBookmark,
  IconHome,
  IconSearch,
  IconSettings,
  IconWave,
} from './Icons'

interface Props {
  tab: TabId
  onTab: (tab: TabId) => void
  savedCount: number
}

const ITEMS: { id: TabId; label: string; icon: ReactNode }[] = [
  { id: 'feed', label: 'Feed', icon: <IconHome /> },
  { id: 'search', label: 'Search', icon: <IconSearch /> },
  { id: 'saved', label: 'Saved', icon: <IconBookmark /> },
  { id: 'settings', label: 'Settings', icon: <IconSettings /> },
]

export function NavRail({ tab, onTab, savedCount }: Props) {
  return (
    <nav className="nav-rail" aria-label="Main navigation">
      <div className="rail-brand">
        <span className="brand-mark">
          <IconWave size={22} />
        </span>
        <span className="brand-name">
          Journal <em>Surfer</em>
        </span>
        <span className="rail-brand-tag">PubMed</span>
      </div>

      <div className="rail-links">
        {ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`rail-link ${tab === item.id ? 'is-active' : ''}`}
            onClick={() => onTab(item.id)}
            aria-current={tab === item.id ? 'page' : undefined}
          >
            {item.icon}
            <span className="rail-link-label">{item.label}</span>
            {item.id === 'saved' && savedCount > 0 && (
              <span className="rail-badge">{savedCount}</span>
            )}
          </button>
        ))}
      </div>

      <div className="rail-foot">
        <span className="rail-foot-dot" />
        <span>PubMed only · private · offline vault</span>
      </div>
    </nav>
  )
}
