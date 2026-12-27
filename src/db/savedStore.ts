import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import { clearLegacySaved, loadLegacySaved } from '../lib/storage'
import type { Paper, SavedArticle } from '../types'

interface JournalDB extends DBSchema {
  saved: {
    key: string
    value: SavedArticle
    indexes: { 'by-savedAt': number }
  }
}

const DB_NAME = 'journal-surfer'
const DB_VERSION = 1

let dbPromise: Promise<IDBPDatabase<JournalDB>> | null = null

function db(): Promise<IDBPDatabase<JournalDB>> {
  if (!dbPromise) {
    dbPromise = openDB<JournalDB>(DB_NAME, DB_VERSION, {
      upgrade(database) {
        if (!database.objectStoreNames.contains('saved')) {
          const store = database.createObjectStore('saved', { keyPath: 'pmid' })
          store.createIndex('by-savedAt', 'savedAt')
        }
      },
    })
  }
  return dbPromise
}

export async function getAllSaved(): Promise<SavedArticle[]> {
  const database = await db()
  const all = await database.getAll('saved')
  return all.sort((a, b) => b.savedAt - a.savedAt)
}

export async function saveArticle(
  paper: Paper,
  meta?: { tag?: string; note?: string },
): Promise<SavedArticle> {
  const existing = await (await db()).get('saved', paper.pmid)
  const record: SavedArticle = {
    ...paper,
    savedAt: existing?.savedAt ?? Date.now(),
    tag: meta?.tag ?? existing?.tag ?? '',
    note: meta?.note ?? existing?.note ?? '',
  }
  await (await db()).put('saved', record)
  return record
}

export async function removeSaved(pmid: string): Promise<void> {
  await (await db()).delete('saved', pmid)
}

export async function updateSavedMeta(
  pmid: string,
  meta: { tag: string; note: string },
): Promise<void> {
  const database = await db()
  const existing = await database.get('saved', pmid)
  if (!existing) return
  await database.put('saved', { ...existing, tag: meta.tag, note: meta.note })
}

/** One-time migration from the old localStorage reading list into IndexedDB. */
export async function migrateLegacySaved(): Promise<void> {
  const legacy = loadLegacySaved()
  if (legacy.length === 0) return
  const database = await db()
  const tx = database.transaction('saved', 'readwrite')
  const now = Date.now()
  for (let i = 0; i < legacy.length; i++) {
    const paper = legacy[i]
    const exists = await tx.store.get(paper.pmid)
    if (exists) continue
    const record: SavedArticle = {
      ...paper,
      keyExcerpt:
        (paper as Paper & { keyExcerpt?: string }).keyExcerpt ??
        (paper as Paper & { summary?: string }).summary ??
        '',
      summaryLabel: paper.summaryLabel || 'Key excerpt',
      savedAt: now - i,
      tag: '',
      note: '',
    }
    await tx.store.put(record)
  }
  await tx.done
  clearLegacySaved()
}

export interface PersistenceStatus {
  supported: boolean
  persisted: boolean
  usage?: number
  quota?: number
}

export async function getPersistenceStatus(): Promise<PersistenceStatus> {
  if (!navigator.storage) {
    return { supported: false, persisted: false }
  }
  let persisted = false
  try {
    persisted = await navigator.storage.persisted()
  } catch {
    persisted = false
  }
  let usage: number | undefined
  let quota: number | undefined
  try {
    const estimate = await navigator.storage.estimate()
    usage = estimate.usage
    quota = estimate.quota
  } catch {
    // estimate is optional
  }
  return { supported: true, persisted, usage, quota }
}

/** Ask the browser/OS to keep IndexedDB data across low-storage eviction. */
export async function requestStoragePersistence(): Promise<PersistenceStatus> {
  if (!navigator.storage?.persist) return getPersistenceStatus()
  try {
    await navigator.storage.persist()
  } catch {
    // Some browsers only allow persist() in response to a user gesture.
  }
  return getPersistenceStatus()
}
