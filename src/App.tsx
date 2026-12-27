import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core'
import { App as CapacitorApp } from '@capacitor/app'
import { Haptics, ImpactStyle } from '@capacitor/haptics'
import './App.css'
import { AbstractSheet } from './components/AbstractSheet'
import { Drawer } from './components/Drawer'
import { ExportSheet } from './components/ExportSheet'
import { FeedView, type SelectField } from './components/FeedView'
import { Header } from './components/Header'
import { NavRail } from './components/NavRail'
import { SavedView } from './components/SavedView'
import { SearchView } from './components/SearchView'
import { SelectOverlay, type SelectOption } from './components/SelectOverlay'
import { SettingsView } from './components/SettingsView'
import { TagNoteSheet } from './components/TagNoteSheet'
import type { PaperDeckHandle } from './components/PaperDeck'
import { RECENCY_OPTIONS, STUDY_FILTERS, TOPICS } from './data/topics'
import {
  getAllSaved,
  migrateLegacySaved,
  removeSaved,
  requestStoragePersistence,
  saveArticle,
  updateSavedMeta,
  type PersistenceStatus,
} from './db/savedStore'
import { useMediaQuery } from './hooks/useMediaQuery'
import { usePubMedFeed } from './hooks/usePubMedFeed'
import {
  DEFAULT_SETTINGS,
  loadRecentSearches,
  loadSettings,
  saveRecentSearches,
  saveSettings,
} from './lib/prefs'
import { clearFeedCache, configurePubMed, getFeedCacheSize } from './services/pubmed'
import type { Paper, SavedArticle, Settings, TabId } from './types'

type Overlay =
  | { kind: 'abstract'; paper: Paper }
  | { kind: 'export'; papers: Paper[] }
  | { kind: 'tagNote'; article: SavedArticle }
  | { kind: 'select'; field: SelectField; anchor?: DOMRect | null }

const STUDY_OPTIONS: SelectOption[] = [
  ...STUDY_FILTERS.map((f) => ({ id: f.id, label: f.label })),
  { id: 'systematic', label: 'Systematic reviews' },
  { id: 'guideline', label: 'Guidelines' },
  { id: 'observational', label: 'Observational studies' },
  { id: 'case', label: 'Case reports' },
]

const SAVED_FILTER_OPTIONS: SelectOption[] = [
  { id: 'all', label: 'All saved' },
  { id: 'rct', label: 'RCTs' },
  { id: 'meta', label: 'Meta-analyses' },
  { id: 'review', label: 'Reviews' },
  { id: 'tagged', label: 'Tagged only' },
  { id: 'noted', label: 'With notes' },
]

function labelOf(options: SelectOption[], id: string): string {
  return options.find((o) => o.id === id)?.label ?? options[0]?.label ?? ''
}

function App() {
  const [settings, setSettings] = useState<Settings>(loadSettings)
  const [tab, setTab] = useState<TabId>('feed')
  const [topicId, setTopicId] = useState(
    () => loadSettings().defaultSpecialty || DEFAULT_SETTINGS.defaultSpecialty,
  )
  const [recency, setRecency] = useState('30d')
  const [studyFilter, setStudyFilter] = useState('all')
  const [freeFullText, setFreeFullText] = useState(false)
  const [savedFilter, setSavedFilter] = useState('all')

  const [searchDraft, setSearchDraft] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [recentSearches, setRecentSearches] = useState<string[]>(loadRecentSearches)

  const [saved, setSaved] = useState<SavedArticle[]>([])
  const [persistence, setPersistence] = useState<PersistenceStatus>({
    supported: false,
    persisted: false,
  })
  const [cacheTick, setCacheTick] = useState(0)
  const [toast, setToast] = useState<string | null>(null)
  const [overlay, setOverlay] = useState<Overlay | null>(null)
  const [chromeHidden, setChromeHidden] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [dailyGoal, setDailyGoal] = useState<number>(() => {
    try {
      const raw = localStorage.getItem('journal-surfer.daily-goal.v1')
      const n = raw ? Number(raw) : 0
      return n === 5 ? 5 : 0
    } catch {
      return 0
    }
  })
  const [cardsReadToday, setCardsReadToday] = useState<number>(() => {
    try {
      const raw = localStorage.getItem('journal-surfer.read.v1')
      if (!raw) return 0
      const parsed = JSON.parse(raw) as { date?: string; count?: number }
      const today = new Date().toISOString().slice(0, 10)
      if (parsed.date === today && typeof parsed.count === 'number') return Math.max(0, parsed.count)
      return 0
    } catch {
      return 0
    }
  })

  const overlayStackRef = useRef<Overlay[]>([])
  const tabRef = useRef<TabId>(tab)
  const drawerOpenRef = useRef(false)
  const toastTimer = useRef<number | undefined>(undefined)
  const feedDeckRef = useRef<PaperDeckHandle>(null)
  const searchDeckRef = useRef<PaperDeckHandle>(null)

  useEffect(() => {
    drawerOpenRef.current = drawerOpen
  }, [drawerOpen])

  const isWide = useMediaQuery('(min-width: 900px)')
  const splitLayout = useMediaQuery(
    '(max-width: 899px) and (orientation: landscape) and (max-height: 540px)',
  )

  const topic = TOPICS.find((t) => t.id === topicId) ?? TOPICS[0]
  const savedIds = useMemo(() => new Set(saved.map((a) => a.pmid)), [saved])

  const showToast = useCallback((message: string) => {
    setToast(message)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 2600)
  }, [])

  const hapticLight = useCallback(() => {
    void Haptics.impact({ style: ImpactStyle.Light }).catch(() => undefined)
  }, [])
  const hapticMedium = useCallback(() => {
    void Haptics.impact({ style: ImpactStyle.Medium }).catch(() => undefined)
  }, [])
  const hapticSelection = useCallback(() => {
    void Haptics.selectionChanged().catch(() => undefined)
  }, [])

  const markCardRead = useCallback(() => {
    setCardsReadToday((prev) => {
      const next = prev + 1
      try {
        localStorage.setItem(
          'journal-surfer.read.v1',
          JSON.stringify({ date: new Date().toISOString().slice(0, 10), count: next }),
        )
      } catch {
        /* ignore */
      }
      return next
    })
  }, [])

  const toggleDailyGoal = useCallback(() => {
    setDailyGoal((prev) => {
      const next = prev === 5 ? 0 : 5
      try {
        localStorage.setItem('journal-surfer.daily-goal.v1', String(next))
      } catch {
        /* ignore */
      }
      return next
    })
    hapticSelection()
  }, [hapticSelection])

  useEffect(() => () => window.clearTimeout(toastTimer.current), [])

  // -------------------------------------------------- history / back button

  useEffect(() => {
    if (!window.history.state?.jsTab) {
      window.history.replaceState({ jsTab: 'feed', jsOverlayDepth: 0 }, '')
    }
    const onPop = (event: PopStateEvent) => {
      const state = (event.state ?? {}) as {
        jsTab?: TabId
        jsOverlayDepth?: number
      }
      const depth = Math.max(0, state.jsOverlayDepth ?? 0)
      const stack = overlayStackRef.current.slice(0, depth)
      overlayStackRef.current = stack
      setOverlay(stack[stack.length - 1] ?? null)
      const nextTab = state.jsTab ?? 'feed'
      tabRef.current = nextTab
      setTab(nextTab)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const navigateTab = useCallback((next: TabId) => {
    if (tabRef.current === next) {
      setDrawerOpen(false)
      return
    }
    overlayStackRef.current = []
    setOverlay(null)
    setChromeHidden(false)
    setDrawerOpen(false)
    tabRef.current = next
    setTab(next)
    window.history.pushState({ jsTab: next, jsOverlayDepth: 0 }, '')
  }, [])

  const toggleChrome = useCallback(() => setChromeHidden((v) => !v), [])
  const immersive = chromeHidden && (tab === 'feed' || tab === 'search')

  const cycleTheme = useCallback(() => {
    setSettings((prev) => {
      const next = prev.theme === 'dark' ? 'oled' : prev.theme === 'oled' ? 'light' : 'dark'
      hapticSelection()
      return { ...prev, theme: next }
    })
  }, [hapticSelection])

  const openOverlay = useCallback((next: Overlay) => {
    const stack = [...overlayStackRef.current, next]
    overlayStackRef.current = stack
    setOverlay(next)
    window.history.pushState(
      { jsTab: tabRef.current, jsOverlayDepth: stack.length },
      '',
    )
  }, [])

  const closeOverlay = useCallback(() => {
    if (overlayStackRef.current.length > 0) {
      window.history.back()
    } else {
      setOverlay(null)
    }
  }, [])

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    let disposed = false
    let handle: { remove: () => void } | undefined
    void CapacitorApp.addListener('backButton', () => {
      if (drawerOpenRef.current) {
        setDrawerOpen(false)
        return
      }
      if (overlayStackRef.current.length > 0) {
        window.history.back()
        return
      }
      if (tabRef.current !== 'feed') {
        navigateTab('feed')
        return
      }
      void CapacitorApp.exitApp()
    }).then((listener) => {
      if (disposed) void listener.remove()
      else handle = listener
    })
    return () => {
      disposed = true
      void handle?.remove()
    }
  }, [navigateTab])

  // ------------------------------------------------- settings, theme, vault

  useEffect(() => {
    configurePubMed(settings)
    saveSettings(settings)
    document.documentElement.dataset.theme = settings.theme
    const themeColor =
      settings.theme === 'light' ? '#F1F2F4' : settings.theme === 'oled' ? '#000000' : '#0A0A0B'
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', themeColor)
    if (Capacitor.isNativePlatform()) {
      void SystemBars.setStyle({
        style: settings.theme === 'light' ? SystemBarsStyle.Light : SystemBarsStyle.Dark,
      }).catch(() => undefined)
    }
  }, [settings])

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => ({ ...prev, ...patch }))
  }, [])

  useEffect(() => {
    void (async () => {
      await migrateLegacySaved()
      const all = await getAllSaved()
      setSaved(all)
      setPersistence(await requestStoragePersistence())
    })().catch(() => {
      showToast('Offline vault could not be opened in this browser')
    })
  }, [showToast])

  // ----------------------------------------------------------- feed & search

  const feed = usePubMedFeed({
    term: topic.query,
    recency,
    studyFilter,
    freeFullText,
    enabled: tab === 'feed',
  })

  const search = usePubMedFeed({
    term: searchQuery,
    recency,
    studyFilter,
    freeFullText,
    enabled: tab === 'search' && Boolean(searchQuery),
  })

  const cacheCount = useMemo(
    () => (tab === 'settings' ? getFeedCacheSize() : 0),
    // Recompute on opening Settings, after fetches, and after clearing the cache.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tab, cacheTick, feed.status, search.status],
  )

  const activeFeed = tab === 'search' ? search : feed
  const activeDeckRef = tab === 'search' ? searchDeckRef : feedDeckRef

  const handleSearch = useCallback((term: string) => {
    setSearchQuery(term)
    setSearchDraft(term)
    setRecentSearches((prev) => {
      const next = [term, ...prev.filter((t) => t !== term)].slice(0, 12)
      saveRecentSearches(next)
      return next
    })
  }, [])

  const clearSearch = useCallback(() => {
    setSearchQuery('')
    setSearchDraft('')
  }, [])

  const resetFilters = useCallback(() => {
    setRecency('30d')
    setStudyFilter('all')
    setFreeFullText(false)
    setTopicId(settings.defaultSpecialty)
    clearSearch()
  }, [clearSearch, settings.defaultSpecialty])

  // ------------------------------------------------------------ saved Vault

  const toggleSave = useCallback(
    async (paper: Paper) => {
      const exists = savedIds.has(paper.pmid)
      try {
        if (exists) {
          await removeSaved(paper.pmid)
          setSaved((prev) => prev.filter((a) => a.pmid !== paper.pmid))
          showToast('Removed from saved vault')
        } else {
          hapticMedium()
          const record = await saveArticle(paper)
          setSaved((prev) => [
            record,
            ...prev.filter((a) => a.pmid !== record.pmid),
          ])
          showToast('Saved offline')
        }
      } catch {
        showToast('Could not update the offline vault')
      }
    },
    [hapticMedium, savedIds, showToast],
  )

  const editMeta = useCallback(
    (article: SavedArticle) => openOverlay({ kind: 'tagNote', article }),
    [openOverlay],
  )

  const handleSaveMeta = useCallback(
    async (pmid: string, tag: string, note: string) => {
      await updateSavedMeta(pmid, { tag, note })
      setSaved((prev) =>
        prev.map((a) => (a.pmid === pmid ? { ...a, tag, note } : a)),
      )
      showToast('Details saved')
    },
    [showToast],
  )

  const handleDeleteSaved = useCallback(
    async (pmid: string) => {
      await removeSaved(pmid)
      setSaved((prev) => prev.filter((a) => a.pmid !== pmid))
      showToast('Removed from saved vault')
    },
    [showToast],
  )

  const handleExport = useCallback(
    (papers: Paper[]) => {
      if (papers.length === 0) return
      openOverlay({ kind: 'export', papers })
    },
    [openOverlay],
  )

  const handleClearCache = useCallback(() => {
    clearFeedCache()
    setCacheTick((t) => t + 1)
    showToast('Feed cache cleared')
  }, [showToast])

  const handleRequestPersistence = useCallback(async () => {
    const status = await requestStoragePersistence()
    setPersistence(status)
    showToast(
      status.persisted
        ? 'Persistent storage enabled'
        : 'Browser declined persistent storage — vault still works offline',
    )
  }, [showToast])

  const handleOpenSelect = useCallback(
    (field: SelectField, anchor: DOMRect) => {
      openOverlay({ kind: 'select', field, anchor })
    },
    [openOverlay],
  )

  const handleSelectOption = useCallback(
    (field: SelectField, id: string) => {
      hapticSelection()
      switch (field) {
        case 'specialty':
          setTopicId(id)
          updateSettings({ defaultSpecialty: id })
          break
        case 'recency':
          setRecency(id)
          break
        case 'study':
          setStudyFilter(id)
          break
        case 'savedFilter':
          setSavedFilter(id)
          break
      }
    },
    [hapticSelection, updateSettings],
  )

  // --------------------------------------------------- keyboard shortcuts

  useEffect(() => {
    if (!isWide || overlay || (tab !== 'feed' && tab !== 'search')) return
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (
        target?.closest('input, textarea, select, [contenteditable="true"]')
      ) {
        return
      }
      const papers = activeFeed.papers
      const index = activeFeed.activeIndex
      const paper = papers[index]
      const key = event.key.toLowerCase()

      switch (key) {
        case 'arrowdown':
        case 'j':
        case 'pagedown':
          event.preventDefault()
          activeDeckRef.current?.step(1)
          break
        case 'arrowup':
        case 'k':
        case 'pageup':
          event.preventDefault()
          activeDeckRef.current?.step(-1)
          break
        case 'home':
          event.preventDefault()
          activeDeckRef.current?.goTo(0)
          break
        case 'end':
          event.preventDefault()
          activeDeckRef.current?.goTo(papers.length - 1)
          break
        case 's':
          if (paper) {
            event.preventDefault()
            void toggleSave(paper)
          }
          break
        case 'a':
        case 'e':
          if (paper) {
            event.preventDefault()
            openOverlay({ kind: 'abstract', paper })
          }
          break
        case 'o':
          if (paper) {
            event.preventDefault()
            window.open(paper.url, '_blank', 'noopener,noreferrer')
          }
          break
        default:
          break
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    activeDeckRef,
    activeFeed.activeIndex,
    activeFeed.papers,
    isWide,
    openOverlay,
    overlay,
    tab,
    toggleSave,
  ])

  const jumpToNextSpecialty = useCallback(() => {
    const idx = TOPICS.findIndex((t) => t.id === topicId)
    const next = TOPICS[(idx + 1) % TOPICS.length]
    setTopicId(next.id)
    updateSettings({ defaultSpecialty: next.id })
    hapticSelection()
    if (tabRef.current !== 'feed') navigateTab('feed')
  }, [hapticSelection, navigateTab, topicId, updateSettings])

  // ------------------------------------------------------------- deck props

  const deckProps = (source: typeof feed, onReset?: () => void) => ({
    papers: source.papers,
    status: source.status,
    error: source.error,
    loadingMore: source.loadingMore,
    hasMore: source.hasMore,
    savedIds,
    activeIndex: source.activeIndex,
    splitLayout,
    refreshing: source.refreshing,
    chromeHidden: immersive,
    gestureEnabled: !overlay,
    settings,
    cardsReadToday,
    dailyGoal,
    specialtyId: topicId,
    specialtyLabel: topic.label,
    onActiveIndex: (next: number) => {
      if (next > source.activeIndex) {
        markCardRead()
        hapticLight()
      } else if (next !== source.activeIndex) {
        hapticLight()
      }
      source.setActiveIndex(next)
    },
    onToggleSave: (paper: Paper) => void toggleSave(paper),
    onExpand: (paper: Paper) => openOverlay({ kind: 'abstract', paper }),
    onExport: (paper: Paper) => handleExport([paper]),
    onRetry: source.retry,
    onRefresh: () => void source.refresh(),
    onLoadMore: () => void source.loadMore(),
    onToggleChrome: toggleChrome,
    onResetFilters: onReset,
    onGoSaved: () => navigateTab('saved'),
    onNextSpecialty: jumpToNextSpecialty,
    nextSpecialtyLabel:
      TOPICS[(TOPICS.findIndex((t) => t.id === topicId) + 1) % TOPICS.length]?.label,
  })

  const selectOptions: Record<SelectField, { title: string; options: SelectOption[]; value: string }> = {
    specialty: {
      title: 'Specialty',
      options: TOPICS.map((t) => ({ id: t.id, label: t.label })),
      value: topicId,
    },
    recency: {
      title: 'Recency',
      options: RECENCY_OPTIONS.map((o) => ({ id: o.id, label: o.label })),
      value: recency,
    },
    study: {
      title: 'Study type',
      options: STUDY_OPTIONS,
      value: studyFilter,
    },
    savedFilter: {
      title: 'Filter saved',
      options: SAVED_FILTER_OPTIONS,
      value: savedFilter,
    },
  }

  const headerInfo: Record<TabId, { title: string; subtitle?: string }> = {
    feed: { title: 'Feed', subtitle: `${topic.label} · most recent first` },
    search: {
      title: 'Search',
      subtitle: searchQuery ? `Results for “${searchQuery}”` : 'Keywords & MeSH',
    },
    saved: { title: 'Saved vault', subtitle: 'Offline on this device' },
    settings: { title: 'Settings', subtitle: 'Preferences & storage' },
  }

  const refreshCurrent = () => {
    if (tab === 'feed') void feed.refresh()
    if (tab === 'search') void search.refresh()
  }

  return (
    <div className={`app-shell ${immersive ? 'is-immersive' : ''}`}>
      <NavRail tab={tab} onTab={navigateTab} savedCount={saved.length} />

      <div className="app">
        <Header
          title={headerInfo[tab].title}
          subtitle={headerInfo[tab].subtitle}
          theme={settings.theme}
          onToggleTheme={cycleTheme}
          onOpenMenu={() => setDrawerOpen((v) => !v)}
          onSearch={() => navigateTab('search')}
          menuOpen={drawerOpen}
        />

        <main className="main">
          {tab === 'feed' && (
            <FeedView
              specialtyLabel={topic.label}
              recencyLabel={labelOf(selectOptions.recency.options, recency)}
              studyLabel={labelOf(selectOptions.study.options, studyFilter)}
              freeFullText={freeFullText}
              onOpenSelect={handleOpenSelect}
              onToggleFreeFullText={() => {
                hapticSelection()
                setFreeFullText((v) => !v)
              }}
              deck={deckProps(feed, resetFilters)}
              deckRef={feedDeckRef}
            />
          )}

          {tab === 'search' && (
            <SearchView
              draft={searchDraft}
              onDraftChange={setSearchDraft}
              activeQuery={searchQuery}
              onSearch={handleSearch}
              onClearSearch={clearSearch}
              recentSearches={recentSearches}
              onClearRecent={() => {
                setRecentSearches([])
                saveRecentSearches([])
              }}
              recencyLabel={labelOf(selectOptions.recency.options, recency)}
              studyLabel={labelOf(selectOptions.study.options, studyFilter)}
              freeFullText={freeFullText}
              onToggleFreeFullText={() => {
                hapticSelection()
                setFreeFullText((v) => !v)
              }}
              onOpenSelect={handleOpenSelect}
              deck={deckProps(search, resetFilters)}
              deckRef={searchDeckRef}
            />
          )}

          {tab === 'saved' && (
            <SavedView
              saved={saved}
              filter={savedFilter}
              filterLabel={labelOf(SAVED_FILTER_OPTIONS, savedFilter)}
              onOpenFilter={(rect) => handleOpenSelect('savedFilter', rect)}
              onToggleSave={(paper) => void toggleSave(paper)}
              onExpand={(paper) => openOverlay({ kind: 'abstract', paper })}
              onEditMeta={editMeta}
              onExport={handleExport}
              onGoFeed={() => navigateTab('feed')}
            />
          )}

          {tab === 'settings' && (
            <SettingsView
              settings={settings}
              specialtyLabel={topic.label}
              onOpenSelect={handleOpenSelect}
              onSettingsChange={updateSettings}
              persistence={persistence}
              onRequestPersistence={() => void handleRequestPersistence()}
              cacheCount={cacheCount}
              onClearCache={handleClearCache}
              savedCount={saved.length}
            />
          )}
        </main>
      </div>

      {overlay?.kind === 'abstract' && (
        <AbstractSheet
          paper={overlay.paper}
          saved={savedIds.has(overlay.paper.pmid)}
          onClose={closeOverlay}
          onToggleSave={(paper) => void toggleSave(paper)}
          onExport={(paper) => handleExport([paper])}
          onEditMeta={(paper) => {
            const article = saved.find((a) => a.pmid === paper.pmid)
            if (article) editMeta(article)
          }}
        />
      )}

      {overlay?.kind === 'export' && (
        <ExportSheet
          papers={overlay.papers}
          onClose={closeOverlay}
          onToast={showToast}
          shareSignature={settings.shareSignature}
          appShareUrl={settings.appShareUrl}
        />
      )}

      {overlay?.kind === 'tagNote' && (
        <TagNoteSheet
          article={overlay.article}
          onClose={closeOverlay}
          onSave={(tag, note) =>
            void handleSaveMeta(overlay.article.pmid, tag, note)
          }
          onDelete={() => void handleDeleteSaved(overlay.article.pmid)}
        />
      )}

      {overlay?.kind === 'select' && (
        <SelectOverlay
          title={selectOptions[overlay.field].title}
          options={selectOptions[overlay.field].options}
          value={selectOptions[overlay.field].value}
          anchor={overlay.anchor}
          onSelect={(id) => handleSelectOption(overlay.field, id)}
          onClose={closeOverlay}
        />
      )}

      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        tab={tab}
        onNavigate={navigateTab}
        settings={settings}
        onSettingsChange={updateSettings}
        onClearCache={handleClearCache}
        onRefresh={refreshCurrent}
        cardsReadToday={cardsReadToday}
        dailyGoal={dailyGoal}
        onToggleDailyGoal={toggleDailyGoal}
      />

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  )
}

export default App
