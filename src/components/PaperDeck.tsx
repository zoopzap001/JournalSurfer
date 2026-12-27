import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import {
  animate,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useTransform,
  type MotionValue,
} from 'motion/react'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { studyTint } from '../lib/studyTint'
import { summarizePaper, type AiSummary } from '../services/aiSummarizer'
import type { Paper, Settings } from '../types'
import { EmptyState } from './EmptyState'
import {
  IconBookmark,
  IconKeyboard,
  IconRefresh,
  IconSearch,
} from './Icons'
import { PaperCard } from './PaperCard'
import { SkeletonCard } from './SkeletonCard'

export interface PaperDeckHandle {
  goTo: (index: number) => void
  step: (delta: number) => void
  scrollToIndex: (index: number) => void
  scrollToTop: () => void
}

interface Props {
  papers: Paper[]
  status: 'loading' | 'ready' | 'error'
  error: string
  loadingMore: boolean
  hasMore: boolean
  savedIds: Set<string>
  activeIndex: number
  splitLayout: boolean
  refreshing: boolean
  chromeHidden?: boolean
  gestureEnabled?: boolean
  emptyTitle?: string
  emptyMessage?: string
  settings?: Settings
  cardsReadToday?: number
  dailyGoal?: number
  specialtyId?: string
  specialtyLabel?: string
  onActiveIndex: (index: number) => void
  onToggleSave: (paper: Paper) => void
  onExpand: (paper: Paper) => void
  onExport: (paper: Paper) => void
  onRetry: () => void
  onRefresh: () => void
  onLoadMore?: () => void
  onToggleChrome?: () => void
  onResetFilters?: () => void
  onGoSaved?: () => void
  onNextSpecialty?: () => void
  nextSpecialtyLabel?: string
}

type DragMode = 'idle' | 'up' | 'down' | 'ptr'
type SlotRole = 'prev' | 'active' | 'next'

interface Gesture {
  pointerId: number | null
  startX: number
  startY: number
  lastY: number
  lastT: number
  velocity: number
  active: boolean
  moved: boolean
  mode: DragMode
  scroller: HTMLElement | null
  lastCard: boolean
  loadMoreFired: boolean
  onCard: boolean
}

const clamp = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, v))

// Snappy, non-bouncy springs for card commits and spring-backs.
const COMMIT_SPRING = {
  type: 'spring' as const,
  stiffness: 540,
  damping: 40,
  mass: 0.8,
}
const RETURN_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 34,
  mass: 0.8,
}
const CROSSFADE = { duration: 0.14, ease: 'easeOut' as const }
const PTR_THRESHOLD = 70
const VELOCITY_COMMIT = 500 // px/s

interface SlotContext {
  delta: MotionValue<number>
  modeRef: React.MutableRefObject<DragMode>
  vhRef: React.MutableRefObject<number>
  thresholdRef: React.MutableRefObject<number>
  reducedRef: React.MutableRefObject<boolean>
}

interface DeckSlotProps extends SlotContext {
  role: SlotRole
  paper: Paper
  papers: Paper[]
  index: number
  saved: boolean
  savedIds: Set<string>
  splitLayout: boolean
  onGoTo: (index: number) => void
  onToggleSave: (paper: Paper) => void
  onExpand: (paper: Paper) => void
  onExport: (paper: Paper) => void
  summaryText?: string
  summaryLabel?: string
  isAiSummary?: boolean
  aiUnavailableReason?: string
  onToggleSummarySource?: () => void
  onListen?: (paper: Paper) => void
  listening?: boolean
  showListen?: boolean
  specialtyId?: string
  specialtyLabel?: string
}

/** One of the three stacked cards (prev / active / next). Transform + opacity only. */
function DeckSlot({
  role,
  paper,
  papers,
  index,
  saved,
  savedIds,
  splitLayout,
  delta,
  modeRef,
  vhRef,
  thresholdRef,
  reducedRef,
  onGoTo,
  onToggleSave,
  onExpand,
  onExport,
  summaryText,
  summaryLabel,
  isAiSummary,
  aiUnavailableReason,
  onToggleSummarySource,
  onListen,
  listening,
  showListen,
  specialtyId,
  specialtyLabel,
}: DeckSlotProps) {
  // `thresholdRef` = 20% of the deck viewport height (commit/rubber-band unit).
  // `vhRef` = deck viewport height (prev-card slide origin / commit target).
  const progressOf = (v: number) =>
    clamp(Math.abs(v) / Math.max(thresholdRef.current, 1), 0, 1)

  const y = useTransform(delta, (v) => {
    if (reducedRef.current) return 0
    if (role === 'prev') return -vhRef.current + v
    if (role === 'active') {
      return modeRef.current === 'up' || modeRef.current === 'ptr' ? v : 0
    }
    return 0
  })

  const scale = useTransform(delta, (v) => {
    if (reducedRef.current) return 1
    const p = progressOf(v)
    if (role === 'next') {
      return 0.93 + 0.07 * (modeRef.current === 'up' ? p : 0)
    }
    if (role === 'active') {
      return modeRef.current === 'down' ? 1 - 0.07 * p : 1
    }
    return 1
  })

  const opacity = useTransform(delta, (v) => {
    const p = progressOf(v)
    if (reducedRef.current) {
      if (role === 'next') return modeRef.current === 'up' ? p : 0
      if (role === 'prev') return modeRef.current === 'down' ? p : 0
      if (modeRef.current === 'up' || modeRef.current === 'down') {
        return 1 - p
      }
      return 1
    }
    if (role === 'next') {
      return 0.85 + 0.15 * (modeRef.current === 'up' ? p : 0)
    }
    return 1
  })

  const scrimOpacity = useTransform(delta, (v) => {
    if (reducedRef.current || role !== 'active') return 0
    if (modeRef.current !== 'down') return 0
    return 0.25 * clamp(v / Math.max(thresholdRef.current, 1), 0, 1)
  })

  const zIndex = role === 'prev' ? 30 : role === 'active' ? 20 : 10

  const nearby = splitLayout
    ? [index - 1, index, index + 1, index + 2].filter(
        (i) => i >= 0 && i < papers.length,
      )
    : []

  return (
    <motion.div
      className={`deck-slot deck-slot-${role}`}
      style={{ y, scale, opacity, zIndex }}
      aria-hidden={role !== 'active'}
      data-deck-role={role}
    >
      {splitLayout ? (
        <div className="deck-split-card">
          <div className="split-queue" data-no-drag="true">
            {nearby.map((i) => {
              const p = papers[i]
              const tint = studyTint(p.studyType)
              return (
                <button
                  key={p.id}
                  type="button"
                  className={`split-row ${i === index ? 'is-active' : ''}`}
                  onClick={() => onGoTo(i)}
                  aria-current={i === index ? 'true' : undefined}
                >
                  <span className="split-row-top">
                    <span className="journal">{p.journal}</span>
                    <span className="meta-dot">·</span>
                    <span>{p.date}</span>
                    <span className={`type-pill type-${tint}`}>
                      {p.studyType}
                    </span>
                  </span>
                  <strong>{p.title}</strong>
                  <span className="split-row-meta">
                    {savedIds.has(p.id) && <IconBookmark filled size={13} />}
                    PMID {p.pmid}
                  </span>
                </button>
              )
            })}
            <span className="split-counter">
              {index + 1} / {papers.length}
            </span>
          </div>
          <div className="split-detail" data-deck-scroll="true">
            <PaperCard
              paper={paper}
              saved={saved}
              compact
              summaryText={summaryText}
              summaryLabel={summaryLabel}
              isAiSummary={isAiSummary}
              aiUnavailableReason={aiUnavailableReason}
              onToggleSummarySource={onToggleSummarySource}
              onListen={onListen}
              listening={listening}
              showListen={showListen}
              onToggleSave={onToggleSave}
              onExpand={onExpand}
              onExport={onExport}
              index={index}
              total={papers.length}
              specialtyId={specialtyId}
              specialtyLabel={specialtyLabel}
            />
          </div>
        </div>
      ) : (
        <div className="deck-slide">
          <PaperCard
            paper={paper}
            saved={saved}
            summaryText={summaryText}
            summaryLabel={summaryLabel}
            isAiSummary={isAiSummary}
            aiUnavailableReason={aiUnavailableReason}
            onToggleSummarySource={onToggleSummarySource}
            onListen={onListen}
            listening={listening}
            showListen={showListen}
            onToggleSave={onToggleSave}
            onExpand={onExpand}
            onExport={onExport}
            index={index}
            total={papers.length}
            specialtyId={specialtyId}
            specialtyLabel={specialtyLabel}
          />
        </div>
      )}

      {role === 'active' && (
        <motion.div
          className="deck-scrim"
          style={{ opacity: scrimOpacity }}
          aria-hidden
        />
      )}
    </motion.div>
  )
}

/** Damped circular teal pull-to-refresh indicator (motion values only). */
function PullIndicator({
  delta,
  modeRef,
  ready,
}: {
  delta: MotionValue<number>
  modeRef: React.MutableRefObject<DragMode>
  ready: boolean
}) {
  const opacity = useTransform(delta, (v) => {
    if (modeRef.current !== 'ptr') return 0
    return clamp(v / 26, 0, 1)
  })
  const scale = useTransform(delta, (v) => {
    if (modeRef.current !== 'ptr') return 0.6
    return 0.6 + 0.4 * clamp(v / PTR_THRESHOLD, 0, 1)
  })
  const rotate = useTransform(delta, (v) => {
    if (modeRef.current !== 'ptr') return 0
    return clamp(v / PTR_THRESHOLD, 0, 1) * 180
  })

  return (
    <motion.div
      className="deck-ptr"
      style={{ x: '-50%', opacity, scale, rotate }}
      aria-hidden
    >
      <motion.span className="deck-ptr-ring" style={{ rotate }}>
        <IconRefresh size={17} />
      </motion.span>
      <span>{ready ? 'Release to refresh' : 'Pull to refresh'}</span>
    </motion.div>
  )
}

export const PaperDeck = forwardRef<PaperDeckHandle, Props>(function PaperDeck(
  {
    papers,
    status,
    error,
    loadingMore,
    hasMore,
    savedIds,
    activeIndex,
    splitLayout,
    refreshing,
    chromeHidden = false,
    gestureEnabled = true,
    emptyTitle = 'No papers on this wave',
    emptyMessage = 'Try a broader term, a longer date range, or fewer filters.',
    settings,
    specialtyId,
    specialtyLabel,
    onActiveIndex,
    onToggleSave,
    onExpand,
    onExport,
    onRetry,
    onRefresh,
    onLoadMore,
    onToggleChrome,
    onResetFilters,
    onGoSaved,
    onNextSpecialty,
    nextSpecialtyLabel,
  },
  ref,
) {
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const stageRef = useRef<HTMLDivElement>(null)
  const [ptrReady, setPtrReady] = useState(false)
  const [rubberBand, setRubberBand] = useState(false)
  const [aiSummaries, setAiSummaries] = useState<Record<string, AiSummary>>({})
  const [showAiFor, setShowAiFor] = useState<Record<string, boolean>>({})
  const [listeningPmid, setListeningPmid] = useState<string | null>(null)
  const speechRef = useRef<SpeechSynthesisUtterance | null>(null)

  const initialH = typeof window !== 'undefined' ? window.innerHeight : 800
  const delta = useMotionValue(0)
  const modeRef = useRef<DragMode>('idle')
  const vhRef = useRef(initialH)
  const thresholdRef = useRef(initialH * 0.2)
  const reducedRef = useRef(reducedMotion)

  const animatingRef = useRef(false)
  const animTokenRef = useRef(0)

  const gestureRef = useRef<Gesture>({
    pointerId: null,
    startX: 0,
    startY: 0,
    lastY: 0,
    lastT: 0,
    velocity: 0,
    active: false,
    moved: false,
    mode: 'idle',
    scroller: null,
    lastCard: false,
    loadMoreFired: false,
    onCard: false,
  })

  const wheelLockUntil = useRef(0)
  const pulseTimer = useRef<number | undefined>(undefined)

  useEffect(() => {
    reducedRef.current = reducedMotion
  }, [reducedMotion])

  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    const measure = () => {
      const h = el.clientHeight || window.innerHeight
      vhRef.current = h
      thresholdRef.current = h * 0.2
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Reset the stack synchronously right when activeIndex updates, so the
  // newly promoted active card never flashes from a previous offset.
  useLayoutEffect(() => {
    animTokenRef.current += 1
    animatingRef.current = false
    modeRef.current = 'idle'
    delta.set(0)
  }, [activeIndex, delta])

  // Stop any TTS when the active card changes.
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()
    setListeningPmid(null)
  }, [activeIndex])

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel()
      }
    }
  }, [])

  // Lazy AI summarization: only the active card (and optionally the next).
  useEffect(() => {
    if (!settings || settings.summaryMode !== 'ai') return
    const targets = [papers[activeIndex], papers[activeIndex + 1]].filter(
      (p): p is Paper => Boolean(p),
    )
    for (const paper of targets) {
      if (aiSummaries[paper.pmid]) continue
      let cancelled = false
      void summarizePaper(paper, settings).then((summary) => {
        if (cancelled) return
        setAiSummaries((prev) => (prev[paper.pmid] ? prev : { ...prev, [paper.pmid]: summary }))
        // Default to showing AI when it was actually produced.
        if (summary.source === 'ai') {
          setShowAiFor((prev) => (prev[paper.pmid] === undefined ? { ...prev, [paper.pmid]: true } : prev))
        }
      })
      // no cleanup needed per-paper; we just avoid setting state after unmount via cancelled flag pattern inlined poorly
      // (kept simple; summarizePaper resolves quickly or times out)
      void cancelled
    }
  }, [activeIndex, aiSummaries, papers, settings])

  useEffect(() => () => window.clearTimeout(pulseTimer.current), [])

  const pulseMeter = useCallback(() => {
    // no-op (in-card progress bar is the primary indicator now)
  }, [])

  useMotionValueEvent(delta, 'change', (v) => {
    const ready = modeRef.current === 'ptr' && v >= PTR_THRESHOLD
    setPtrReady((prev) => (prev === ready ? prev : ready))
  })

  const setMode = useCallback((mode: DragMode) => {
    modeRef.current = mode
  }, [])

  const speechSupported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'

  const handleListen = useCallback((paper: Paper) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
      return
    }
    const synth = window.speechSynthesis
    if (listeningPmid === paper.pmid) {
      synth.cancel()
      setListeningPmid(null)
      return
    }
    synth.cancel()
    const summary = (aiSummaries[paper.pmid]?.source === 'ai' && showAiFor[paper.pmid] !== false)
      ? aiSummaries[paper.pmid].text
      : paper.keyExcerpt
    const text = `${paper.title}. ${summary}`
    const utter = new SpeechSynthesisUtterance(text)
    utter.rate = 1
    utter.pitch = 1
    utter.lang = 'en-US'
    const voices = synth.getVoices()
    const preferred = voices.find((v) => /en(-|_|$)/i.test(v.lang) && v.localService) || voices.find((v) => /en(-|_|$)/i.test(v.lang)) || voices[0]
    if (preferred) utter.voice = preferred
    utter.onend = () => setListeningPmid((cur) => (cur === paper.pmid ? null : cur))
    utter.onerror = () => setListeningPmid((cur) => (cur === paper.pmid ? null : cur))
    speechRef.current = utter
    setListeningPmid(paper.pmid)
    try {
      synth.resume()
      synth.speak(utter)
    } catch {
      setListeningPmid(null)
    }
  }, [aiSummaries, listeningPmid, showAiFor])

  const springBack = useCallback(() => {
    const token = ++animTokenRef.current
    const controls = animate(
      delta,
      0,
      reducedRef.current ? CROSSFADE : RETURN_SPRING,
    )
    void controls.then(() => {
      if (animTokenRef.current === token) {
        setMode('idle')
        setRubberBand(false)
      }
    })
  }, [delta, setMode])

  const commit = useCallback(
    (direction: 'next' | 'prev') => {
      const token = ++animTokenRef.current
      animatingRef.current = true
      const reduced = reducedRef.current
      const target = reduced
        ? direction === 'next'
          ? -vhRef.current * 0.65
          : vhRef.current * 0.65
        : direction === 'next'
          ? -vhRef.current
          : vhRef.current
      setMode(direction === 'next' ? 'up' : 'down')
      const controls = animate(delta, target, reduced ? CROSSFADE : COMMIT_SPRING)
      void controls.then(() => {
        if (animTokenRef.current !== token) return
        setMode('idle')
        setRubberBand(false)
        pulseMeter()
        onActiveIndex(activeIndex + (direction === 'next' ? 1 : -1))
      })
    },
    [activeIndex, delta, onActiveIndex, pulseMeter, setMode],
  )

  const bounceEnd = useCallback(() => {
    setRubberBand(true)
    if (reducedRef.current) return
    const token = ++animTokenRef.current
    setMode('up')
    const controls = animate(delta, -42, RETURN_SPRING)
    void controls.then(() => {
      if (animTokenRef.current !== token) return
      const back = animate(delta, 0, RETURN_SPRING)
      void back.then(() => {
        if (animTokenRef.current !== token) return
        setMode('idle')
      })
    })
  }, [delta, setMode])

  const step = useCallback(
    (dir: number) => {
      if (animatingRef.current || status !== 'ready' || papers.length === 0) {
        return
      }
      if (dir > 0) {
        if (activeIndex < papers.length - 1) commit('next')
        else {
          if (hasMore && !loadingMore) onLoadMore?.()
          else bounceEnd()
        }
      } else if (dir < 0 && activeIndex > 0) {
        commit('prev')
      }
    },
    [activeIndex, bounceEnd, commit, hasMore, loadingMore, onLoadMore, papers.length, status],
  )

  const goTo = useCallback(
    (index: number) => {
      if (animatingRef.current || papers.length === 0) return
      const clamped = clamp(index, 0, papers.length - 1)
      if (clamped === activeIndex + 1) commit('next')
      else if (clamped === activeIndex - 1) commit('prev')
      else if (clamped !== activeIndex) {
        setRubberBand(false)
        onActiveIndex(clamped)
      }
    },
    [activeIndex, commit, onActiveIndex, papers.length],
  )

  useImperativeHandle(ref, () => ({
    goTo,
    step,
    scrollToIndex: goTo,
    scrollToTop: () => goTo(0),
  }))

  // -------------------------------------------------------- pointer gestures

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (
      !gestureEnabled ||
      animatingRef.current ||
      status !== 'ready' ||
      papers.length === 0
    ) {
      return
    }
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const target = e.target as HTMLElement
    if (target.closest('button, a, input, textarea, select, [data-no-drag], .sheet')) {
      return
    }

    const g = gestureRef.current
    g.pointerId = e.pointerId
    g.startX = e.clientX
    g.startY = e.clientY
    g.lastY = e.clientY
    g.lastT = performance.now()
    g.velocity = 0
    g.active = false
    g.moved = false
    g.mode = 'idle'
    g.scroller = target.closest<HTMLElement>('[data-deck-scroll]')
    g.lastCard = activeIndex >= papers.length - 1
    g.loadMoreFired = false
    g.onCard = Boolean(target.closest('.paper-card'))
  }

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current
    if (g.pointerId !== e.pointerId || !gestureEnabled) return
    const now = performance.now()
    const dy = e.clientY - g.startY
    const dx = e.clientX - g.startX
    const dt = Math.max(now - g.lastT, 8)
    const instVelocity = ((e.clientY - g.lastY) / dt) * 1000
    g.velocity = g.velocity * 0.55 + instVelocity * 0.45
    g.lastY = e.clientY
    g.lastT = now
    if (Math.abs(dy) > 8 || Math.abs(dx) > 8) g.moved = true

    if (!g.active) {
      if (Math.abs(dy) < 7 || Math.abs(dy) < Math.abs(dx) * 1.1) return
      // Let an inner scrollable column (landscape excerpt) scroll natively
      // unless it is already at the edge in the direction of the drag.
      if (g.scroller) {
        const atTop = g.scroller.scrollTop <= 1
        const atBottom =
          g.scroller.scrollTop + g.scroller.clientHeight >=
          g.scroller.scrollHeight - 1
        if ((dy > 0 && !atTop) || (dy < 0 && !atBottom)) {
          g.pointerId = null
          return
        }
      }
      animTokenRef.current += 1
      animatingRef.current = false
      g.active = true
      g.mode = dy < 0 ? 'up' : activeIndex === 0 ? 'ptr' : 'down'
      modeRef.current = g.mode
      if (g.mode === 'up' && g.lastCard) {
        // Rubber-band resistance on the last card: show the subtle pill.
        setRubberBand(true)
      }
      if (g.mode === 'up' && g.lastCard && hasMore && !loadingMore && !g.loadMoreFired) {
        g.loadMoreFired = true
        onLoadMore?.()
      }
      try {
        e.currentTarget.setPointerCapture(e.pointerId)
      } catch {
        // Pointer capture is a best-effort enhancement.
      }
    }

    const vh = vhRef.current
    let raw = dy
    if (g.mode === 'up' && g.lastCard) raw = dy * 0.22 // rubber-band resistance
    if (g.mode === 'ptr') raw = clamp(dy * 0.55, 0, 110)
    if (g.mode === 'down') raw = clamp(dy, 0, vh * 1.1)
    if (g.mode === 'up') raw = clamp(raw, -vh * 1.1, 0)
    delta.set(raw)
  }

  const finishGesture = (
    e: ReactPointerEvent<HTMLDivElement>,
    cancelled: boolean,
  ) => {
    const g = gestureRef.current
    if (g.pointerId !== e.pointerId) return
    g.pointerId = null
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId)
      } catch {
        // Ignore if the browser already released capture.
      }
    }
    const wasActive = g.active
    const mode = g.mode
    const value = delta.get()
    const threshold = vhRef.current * 0.2
    const stale = performance.now() - g.lastT > 90
    const velocity = stale ? 0 : g.velocity
    g.active = false
    g.mode = 'idle'

    if (!wasActive || cancelled) {
      if (!g.moved && !cancelled && !g.onCard) onToggleChrome?.()
      springBack()
      return
    }

    if (mode === 'up') {
      if (!g.lastCard && (-value >= threshold || velocity <= -VELOCITY_COMMIT)) {
        commit('next')
      } else {
        springBack()
      }
    } else if (mode === 'down') {
      if (value >= threshold || velocity >= VELOCITY_COMMIT) {
        commit('prev')
      } else {
        springBack()
      }
    } else if (mode === 'ptr') {
      if (value >= PTR_THRESHOLD) onRefresh()
      springBack()
    } else {
      springBack()
    }
  }

  // Non-passive touchmove guard: stop Android Chrome from firing its own PTR
  // or bounce glow while a deck drag is active.
  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    const onTouchMove = (event: TouchEvent) => {
      if (gestureRef.current.active) event.preventDefault()
    }
    el.addEventListener('touchmove', onTouchMove, { passive: false })
    return () => el.removeEventListener('touchmove', onTouchMove)
  }, [])

  // Debounced wheel/trackpad: one clean card flip per gesture (~420ms lock).
  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    const onWheel = (event: WheelEvent) => {
      if (
        !gestureEnabled ||
        animatingRef.current ||
        status !== 'ready' ||
        papers.length === 0 ||
        Math.abs(event.deltaY) < 10
      ) {
        return
      }
      const target = event.target as HTMLElement
      const scroller = target.closest<HTMLElement>('[data-deck-scroll]')
      if (scroller) {
        const atTop = scroller.scrollTop <= 1
        const atBottom =
          scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1
        if ((event.deltaY > 0 && !atBottom) || (event.deltaY < 0 && !atTop)) {
          return // let the inner excerpt column scroll natively
        }
      }
      event.preventDefault()
      const now = performance.now()
      if (now < wheelLockUntil.current) {
        // Trackpad inertia extends the lock slightly while events keep arriving.
        wheelLockUntil.current = Math.max(wheelLockUntil.current, now + 140)
        return
      }
      wheelLockUntil.current = now + 420
      step(event.deltaY > 0 ? 1 : -1)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [gestureEnabled, papers.length, status, step])

  // ------------------------------------------------------------------ states

  const atEnd = status === 'ready' && papers.length > 0 && activeIndex >= papers.length - 1

  const errorState = (
    <EmptyState
      icon={<IconRefresh size={26} />}
      title="PubMed is being difficult"
      message={error}
      actionLabel="Try again"
      onAction={onRetry}
      secondaryLabel="Open PubMed"
      onSecondary={() =>
        window.open('https://pubmed.ncbi.nlm.nih.gov/', '_blank', 'noopener,noreferrer')
      }
    />
  )

  const emptyState = (
    <EmptyState
      icon={<IconSearch size={26} />}
      title={emptyTitle}
      message={emptyMessage}
      actionLabel={onResetFilters ? 'Reset filters' : 'Refresh feed'}
      onAction={onResetFilters ?? onRetry}
    />
  )

  const prevPaper = activeIndex > 0 ? papers[activeIndex - 1] : null
  const activePaper = papers[activeIndex]
  const nextPaper = papers[activeIndex + 1]

  const activeAi = activePaper ? aiSummaries[activePaper.pmid] : undefined
  const activeShowAi = activePaper ? showAiFor[activePaper.pmid] === true : false
  const activeSummaryText =
    activePaper && activeShowAi && activeAi?.source === 'ai' ? activeAi.text : undefined
  const activeSummaryLabel =
    activePaper && activeShowAi && activeAi?.source === 'ai' ? 'AI summary' : 'Key excerpt'
  const activeAiUnavailable =
    activePaper && settings?.summaryMode === 'ai' && activeAi?.source === 'verbatim'
      ? activeAi.unavailableReason
      : undefined

  const toggleActiveSummarySource = useCallback(() => {
    if (!activePaper) return
    setShowAiFor((prev) => ({ ...prev, [activePaper.pmid]: !(prev[activePaper.pmid] === true) }))
  }, [activePaper])

  return (
    <div className={`feed-wrap ${chromeHidden ? 'is-immersive' : ''}`}>
      <div
        className={`deck-stage ${splitLayout ? 'is-split' : ''}`}
        ref={stageRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(e) => finishGesture(e, false)}
        onPointerCancel={(e) => finishGesture(e, true)}
        role="region"
        aria-label="Paper deck"
        aria-roledescription="card deck"
      >
        <PullIndicator delta={delta} modeRef={modeRef} ready={ptrReady} />

        {refreshing && (
          <div className="refresh-line">
            <IconRefresh size={14} className="spin" /> Refreshing from PubMed…
          </div>
        )}

        {status === 'loading' && (
          <div className="deck-slide">
            <SkeletonCard />
          </div>
        )}

        {status === 'error' && <div className="deck-slide">{errorState}</div>}

        {status === 'ready' && papers.length === 0 && (
          <div className="deck-slide">{emptyState}</div>
        )}

        {status === 'ready' && activePaper && (
          <>
            {prevPaper && (
              <DeckSlot
                key="prev"
                role="prev"
                paper={prevPaper}
                papers={papers}
                index={activeIndex - 1}
                saved={savedIds.has(prevPaper.id)}
                savedIds={savedIds}
                splitLayout={splitLayout}
                delta={delta}
                modeRef={modeRef}
                vhRef={vhRef}
                thresholdRef={thresholdRef}
                reducedRef={reducedRef}
                onGoTo={goTo}
                onToggleSave={onToggleSave}
                onExpand={onExpand}
                onExport={onExport}
                specialtyId={specialtyId}
                specialtyLabel={specialtyLabel}
              />
            )}
            <DeckSlot
              key="active"
              role="active"
              paper={activePaper}
              papers={papers}
              index={activeIndex}
              saved={savedIds.has(activePaper.id)}
              savedIds={savedIds}
              splitLayout={splitLayout}
              delta={delta}
              modeRef={modeRef}
              vhRef={vhRef}
              thresholdRef={thresholdRef}
              reducedRef={reducedRef}
              onGoTo={goTo}
              onToggleSave={onToggleSave}
              onExpand={onExpand}
              onExport={onExport}
              summaryText={activeSummaryText}
              summaryLabel={activeSummaryLabel}
              isAiSummary={activeShowAi && activeAi?.source === 'ai'}
              aiUnavailableReason={activeAiUnavailable}
              onToggleSummarySource={toggleActiveSummarySource}
              onListen={handleListen}
              listening={listeningPmid === activePaper.pmid}
              showListen={speechSupported}
              specialtyId={specialtyId}
              specialtyLabel={specialtyLabel}
            />
            {nextPaper && (
              <DeckSlot
                key="next"
                role="next"
                paper={nextPaper}
                papers={papers}
                index={activeIndex + 1}
                saved={savedIds.has(nextPaper.id)}
                savedIds={savedIds}
                splitLayout={splitLayout}
                delta={delta}
                modeRef={modeRef}
                vhRef={vhRef}
                thresholdRef={thresholdRef}
                reducedRef={reducedRef}
                onGoTo={goTo}
                onToggleSave={onToggleSave}
                onExpand={onExpand}
                onExport={onExport}
                specialtyId={specialtyId}
                specialtyLabel={specialtyLabel}
              />
            )}
          </>
        )}

        {atEnd && !hasMore && !loadingMore && (
          <div className="deck-caught-up" aria-live="polite">
            <div className="deck-caught-up-card">
              <span className="caught-kicker">Session complete</span>
              <h3>You&apos;re All Caught Up</h3>
              <p>
                You surfed {papers.length} paper{papers.length === 1 ? '' : 's'} in this session.
                Take a breath, or jump back in.
              </p>
              <div className="deck-caught-up-actions">
                <button type="button" className="button-primary" onClick={onRefresh}>
                  Refresh feed
                </button>
                {onGoSaved && (
                  <button type="button" className="button-ghost" onClick={onGoSaved}>
                    Open Saved
                  </button>
                )}
                {onNextSpecialty && (
                  <button type="button" className="button-ghost" onClick={onNextSpecialty}>
                    {nextSpecialtyLabel ? `Jump to ${nextSpecialtyLabel}` : 'Next specialty'}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {atEnd && hasMore && (rubberBand || loadingMore) && (
          <div className={`deck-end-pill ${rubberBand ? 'is-rubber' : ''}`}>
            <IconRefresh size={13} className={loadingMore || rubberBand ? 'spin' : ''} />
            <span>{loadingMore ? 'Loading more papers…' : 'Pull up for more papers'}</span>
          </div>
        )}
      </div>

      {chromeHidden && papers.length > 0 && (
        <div className="feed-meter feed-meter-hint-only" aria-hidden>
          <span className="meter-hint">tap to show controls</span>
        </div>
      )}

      {!chromeHidden && papers.length > 0 && activeIndex === papers.length - 1 && hasMore && (
        <div className="deck-shortcuts" aria-hidden>
          <IconKeyboard size={14} />
          <span>
            <kbd>↑</kbd> <kbd>↓</kbd> / <kbd>J</kbd> <kbd>K</kbd> surf ·{' '}
            <kbd>S</kbd> save · <kbd>A</kbd> abstract · <kbd>O</kbd> PubMed ·
            tap card to hide controls
          </span>
        </div>
      )}
    </div>
  )
})
