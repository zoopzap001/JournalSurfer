import type { ThemeName } from '../types'
import { IconMenu, IconMoon, IconSearch, IconSun } from './Icons'

interface Props {
  title: string
  subtitle?: string
  theme: ThemeName
  onToggleTheme: () => void
  onOpenMenu: () => void
  onSearch: () => void
  menuOpen?: boolean
}

function themeLabel(theme: ThemeName): string {
  if (theme === 'oled') return 'OLED'
  if (theme === 'light') return 'Light'
  return 'Dark'
}

export function Header({
  title,
  subtitle,
  theme,
  onToggleTheme,
  onOpenMenu,
  onSearch,
  menuOpen = false,
}: Props) {
  const next = theme === 'dark' ? 'OLED' : theme === 'oled' ? 'Light' : 'Dark'
  return (
    <header className="app-header">
      <button
        type="button"
        className="icon-button menu-button"
        onClick={(e) => {
          e.stopPropagation()
          onOpenMenu()
        }}
        aria-label="Open menu"
        aria-expanded={menuOpen}
        aria-controls="app-drawer"
        title="Menu"
      >
        <IconMenu size={20} />
      </button>

      <div className="header-center">
        <div className="brand header-brand">
          <span className="brand-name">
            Journal <span className="brand-accent">Surfer</span>
          </span>
        </div>
        <p className="header-context" title={subtitle || title}>
          {subtitle || title}
        </p>
      </div>

      <div className="header-actions">
        <button
          type="button"
          className="icon-button"
          onClick={onToggleTheme}
          aria-label={`Switch theme (current ${themeLabel(theme)}). Next: ${next}`}
          title={`Theme: ${themeLabel(theme)} (tap for ${next})`}
        >
          {theme === 'light' ? <IconMoon size={18} /> : <IconSun size={18} />}
        </button>
        <button
          type="button"
          className="icon-button"
          onClick={onSearch}
          aria-label="Open search"
          title="Search"
        >
          <IconSearch size={18} />
        </button>
      </div>
    </header>
  )
}
