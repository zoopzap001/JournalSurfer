/** App-level configuration shared by UI, share/export outputs, and packaging. */
export const APP_NAME = 'Journal Surfer'
export const APP_TAGLINE = '60-word PubMed research cards for busy clinicians.'
// Public project link shown in share footer (when enabled in Settings).
export const APP_SHARE_URL = 'https://github.com/zoopzap001/JournalSurfer'
export const DEFAULT_SHARE_TAGLINE =
  '60-word PubMed research cards for busy clinicians.'

/** Returns the share URL only when a real link has been configured. */
export function getConfiguredShareUrl(): string {
  const v = (APP_SHARE_URL || '').trim()
  if (!v || v === '[Add app link here]' || v.includes('example.com')) return ''
  return v
}
