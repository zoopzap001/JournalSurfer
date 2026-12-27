/** Extract up to three summary stat chips from a paper abstract. */

export interface StatChip {
  id: string
  label: string
  value: string
}

function push(chips: StatChip[], id: string, label: string, value: string): StatChip | null {
  if (chips.length >= 3) return null
  if (chips.some((c) => c.id === id)) return null
  chips.push({ id, label, value })
  return chips[chips.length - 1]
}

const PATTERNS: Array<{ id: string; label: string; re: RegExp; render: (m: RegExpMatchArray) => string }> = [
  {
    id: 'n',
    label: 'Sample size',
    re: /\bn\s*=\s*([0-9][0-9,]*)/i,
    render: (m) => `n = ${m[1].replace(/,/g, '')}`,
  },
  {
    id: 'p',
    label: 'p-value',
    re: /\bp\s*[<>=]\s*([0-9]*\.?[0-9]+)/i,
    render: (m) => {
      const sign = /\bp\s*<\s/.test(m[0]) ? '<' : '='
      return `${sign} ${m[1]}`
    },
  },
  {
    id: 'or',
    label: 'OR',
    re: /\b(OR|HR|RR)\s+([0-9]*\.?[0-9]+)/i,
    render: (m) => `${m[1].toUpperCase()} ${m[2]}`,
  },
  {
    id: 'ci',
    label: '95% CI',
    re: /95%\s*CI[:\s]*([0-9]+(?:\.[0-9]+)?)\s*[-–]\s*([0-9]+(?:\.[0-9]+)?)/,
    render: (m) => `95% CI ${m[1]}–${m[2]}`,
  },
  {
    id: 'pct',
    label: 'Effect',
    re: /\b([0-9]+(?:\.[0-9]+)?)%\b/,
    render: (m) => `${m[1]}%`,
  },
]

/** Extract stat chips from an abstract string or its sections' text. */
export function extractStatChips(abstractOrSections: string | { text: string }[]): StatChip[] {
  const texts: string[] = []
  if (typeof abstractOrSections === 'string') {
    texts.push(abstractOrSections)
  } else {
    for (const item of abstractOrSections) {
      if (item && typeof item === 'object' && typeof item.text === 'string') {
        texts.push(item.text)
      }
    }
  }
  const joined = texts.join('\n ')
  const chips: StatChip[] = []
  for (const pattern of PATTERNS) {
    if (chips.length >= 3) break
    const match = joined.match(pattern.re)
    if (!match) continue
    const chip = push(chips, pattern.id, pattern.label, pattern.render(match))
    if (!chip) break
  }
  return chips
}
