import { useCallback, useEffect, useRef, useState } from 'react'
import { pubmedSource } from '../services/pubmed'
import type { Paper } from '../types'

const PAGE_SIZE = 20

interface Params {
  term: string
  recency: string
  studyFilter: string
  freeFullText: boolean
  enabled?: boolean
}

export function usePubMedFeed({
  term,
  recency,
  studyFilter,
  freeFullText,
  enabled = true,
}: Params) {
  const paramsKey = `${term}|${recency}|${studyFilter}|${freeFullText}`

  const [loadedKey, setLoadedKey] = useState(paramsKey)
  const [papers, setPapers] = useState<Paper[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [error, setError] = useState('')
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const [retryTick, setRetryTick] = useState(0)

  const offsetRef = useRef(0)
  const activeKeyRef = useRef(paramsKey)
  const busyRef = useRef(false)

  // Reset derived feed state during render when query params change.
  if (loadedKey !== paramsKey) {
    setLoadedKey(paramsKey)
    setPapers([])
    setStatus('loading')
    setError('')
    setHasMore(false)
    setActiveIndex(0)
  }

  const fetchFirst = useCallback(
    async (signal: AbortSignal, resetPapers: boolean) => {
      try {
        const result = await pubmedSource.fetchPapers({
          term,
          recency,
          studyFilter,
          freeFullText,
          offset: 0,
          limit: PAGE_SIZE,
          signal,
        })
        if (signal.aborted || activeKeyRef.current !== paramsKey) return
        offsetRef.current = PAGE_SIZE
        setPapers(result.papers)
        setHasMore(result.hasMore)
        setError('')
        setStatus('ready')
      } catch (err) {
        if (signal.aborted || activeKeyRef.current !== paramsKey) return
        if (resetPapers) setPapers([])
        setError(
          err instanceof Error
            ? err.message
            : 'Something went wrong while talking to PubMed.',
        )
        setStatus('error')
      }
    },
    [freeFullText, paramsKey, recency, studyFilter, term],
  )

  useEffect(() => {
    activeKeyRef.current = paramsKey
    offsetRef.current = 0
    if (!enabled) return
    const controller = new AbortController()
    void Promise.resolve().then(() => fetchFirst(controller.signal, true))
    return () => controller.abort()
  }, [enabled, fetchFirst, paramsKey, retryTick])

  const refresh = useCallback(async () => {
    if (refreshing || busyRef.current) return
    busyRef.current = true
    setRefreshing(true)
    const controller = new AbortController()
    try {
      const result = await pubmedSource.fetchPapers({
        term,
        recency,
        studyFilter,
        freeFullText,
        offset: 0,
        limit: PAGE_SIZE,
        signal: controller.signal,
        forceRefresh: true,
      })
      if (!controller.signal.aborted && activeKeyRef.current === paramsKey) {
        offsetRef.current = PAGE_SIZE
        setPapers(result.papers)
        setHasMore(result.hasMore)
        setActiveIndex(0)
        setError('')
        setStatus('ready')
      }
    } catch (err) {
      if (!controller.signal.aborted && activeKeyRef.current === paramsKey) {
        setError(
          err instanceof Error ? err.message : 'Could not refresh PubMed.',
        )
        setStatus('error')
      }
    } finally {
      busyRef.current = false
      setRefreshing(false)
    }
  }, [freeFullText, paramsKey, recency, refreshing, studyFilter, term])

  const retry = useCallback(() => {
    setStatus('loading')
    setError('')
    setRetryTick((t) => t + 1)
  }, [])

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore || status !== 'ready' || busyRef.current) return
    const key = paramsKey
    const offset = offsetRef.current
    busyRef.current = true
    setLoadingMore(true)
    try {
      const result = await pubmedSource.fetchPapers({
        term,
        recency,
        studyFilter,
        freeFullText,
        offset,
        limit: PAGE_SIZE,
      })
      if (activeKeyRef.current !== key) return
      offsetRef.current = offset + PAGE_SIZE
      setHasMore(result.hasMore && result.papers.length > 0)
      setPapers((prev) => {
        const seen = new Set(prev.map((p) => p.id))
        return [...prev, ...result.papers.filter((p) => !seen.has(p.id))]
      })
    } catch {
      if (activeKeyRef.current === key) {
        setHasMore(false)
      }
    } finally {
      busyRef.current = false
      setLoadingMore(false)
    }
  }, [freeFullText, hasMore, loadingMore, paramsKey, recency, status, studyFilter, term])

  // Prefetch the next page when the reader nears the end of the batch.
  useEffect(() => {
    if (!enabled || status !== 'ready' || papers.length === 0) return
    if (activeIndex >= papers.length - 3) void loadMore()
  }, [activeIndex, enabled, loadMore, papers.length, status])

  return {
    papers,
    status,
    error,
    hasMore,
    loadingMore,
    refreshing,
    activeIndex,
    setActiveIndex,
    refresh,
    retry,
    loadMore,
  }
}
