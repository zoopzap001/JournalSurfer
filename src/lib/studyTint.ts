import type { StudyType } from '../types'

/** Maps a study type to its pill colour family. */
export function studyTint(type: StudyType): string {
  switch (type) {
    case 'Meta-Analysis':
      return 'indigo'
    case 'Systematic Review':
      return 'violet'
    case 'RCT':
      return 'emerald'
    case 'Review':
      return 'sky'
    case 'Case Report':
      return 'coral'
    case 'Trial':
      return 'teal'
    case 'Guideline':
      return 'amber'
    case 'Observational':
      return 'cyan'
    default:
      return 'slate'
  }
}
