export interface Topic {
  id: string
  label: string
  query: string
}

export const TOPICS: Topic[] = [
  {
    id: 'general',
    label: 'General Medicine',
    query:
      '("internal medicine"[MeSH Terms] OR "family practice"[MeSH Terms] OR "general practice"[MeSH Terms])',
  },
  {
    id: 'ent',
    label: 'ENT',
    query:
      '("otolaryngology"[MeSH Terms] OR "otorhinolaryngologic diseases"[MeSH Terms])',
  },
  {
    id: 'cardiology',
    label: 'Cardiology',
    query: '("cardiology"[MeSH Terms] OR "cardiovascular diseases"[MeSH Terms])',
  },
  {
    id: 'oncology',
    label: 'Oncology',
    query: '("medical oncology"[MeSH Terms] OR "neoplasms"[MeSH Terms])',
  },
  {
    id: 'pediatrics',
    label: 'Pediatrics',
    query: '("pediatrics"[MeSH Terms] OR "child"[MeSH Terms])',
  },
  {
    id: 'neuro',
    label: 'Neurology',
    query: '("neurology"[MeSH Terms] OR "nervous system diseases"[MeSH Terms])',
  },
  {
    id: 'psych',
    label: 'Psychiatry',
    query: '("psychiatry"[MeSH Terms] OR "mental disorders"[MeSH Terms])',
  },
  {
    id: 'id',
    label: 'Infectious Disease',
    query:
      '("communicable diseases"[MeSH Terms] OR "infectious disease medicine"[MeSH Terms])',
  },
  {
    id: 'ai',
    label: 'AI in Medicine',
    query:
      '("artificial intelligence"[MeSH Terms] OR "machine learning"[Title/Abstract] OR "deep learning"[Title/Abstract] OR "large language model"[Title/Abstract]) AND (medicine[Title/Abstract] OR clinical[Title/Abstract])',
  },
]

export interface RecencyOption {
  id: string
  label: string
}

export const RECENCY_OPTIONS: RecencyOption[] = [
  { id: '7d', label: '7 days' },
  { id: '30d', label: '30 days' },
  { id: 'year', label: 'This year' },
  { id: 'all', label: 'All time' },
]

export interface StudyFilter {
  id: string
  label: string
}

export const STUDY_FILTERS: StudyFilter[] = [
  { id: 'all', label: 'All types' },
  { id: 'rct', label: 'RCTs' },
  { id: 'meta', label: 'Meta-analyses' },
  { id: 'review', label: 'Reviews' },
]
