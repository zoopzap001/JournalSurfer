import type { Paper } from '../types'

/** Legacy v1 key — only used to migrate saved papers into IndexedDB. */
const LEGACY_SAVED_KEY = 'journal-surfer.saved.v1'

export function loadLegacySaved(): Paper[] {
  try {
    const raw = localStorage.getItem(LEGACY_SAVED_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (item): item is Paper =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as Paper).pmid === 'string' &&
        typeof (item as Paper).title === 'string',
    )
  } catch {
    return []
  }
}

export function clearLegacySaved(): void {
  try {
    localStorage.removeItem(LEGACY_SAVED_KEY)
  } catch {
    // ignore
  }
}
