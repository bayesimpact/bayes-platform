import {
  SidePanelHostContext,
  type SidePanelHostState,
  type SidePanelOpener,
  type SidePanelTab,
} from "@bayes-platform/app-ui/compositions/side-panel-host-context"
import { isApplePlatform } from "@bayes-platform/frontend-lib"
import {
  isValidElement,
  type ReactNode,
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react"

type TabsState = {
  tabs: SidePanelTab[]
  activeTabId: string | null
  /** The tab that was in front last, kept once the panel closed: the shortcut opens it again. */
  lastActiveTabId: string | null
  /**
   * Whether a close-all empties the panel: each tab it removes keeps, as the one in front last,
   * the tab that was in front when it started, not the neighbour that came in front meanwhile.
   */
  isClosingAll: boolean
  focusRequest: SidePanelHostState["focusRequest"]
}

/** The tab that comes in front when the active one leaves: its left neighbour, else the next. */
function neighbourOf(tabs: SidePanelTab[], id: string) {
  const index = tabs.findIndex((tab) => tab.id === id)
  const remaining = tabs.filter((tab) => tab.id !== id)
  return remaining[Math.max(index - 1, 0)]?.id ?? null
}

/**
 * Whether two things a menu shows are the same: the same value, or two elements of one type with
 * the same key and the same props, as a page makes again at each render where the React
 * Compiler does not keep it.
 */
function isSameNode(first: ReactNode, second: ReactNode) {
  if (Object.is(first, second)) return true
  if (!isValidElement(first) || !isValidElement(second)) return false
  if (first.type !== second.type || first.key !== second.key) return false
  // Safe: the props of an element are an object, whatever its type.
  const firstProps = first.props as Record<string, unknown>
  const secondProps = second.props as Record<string, unknown>
  const keys = Object.keys(firstProps)
  return (
    keys.length === Object.keys(secondProps).length &&
    keys.every(
      (key) => Object.hasOwn(secondProps, key) && Object.is(firstProps[key], secondProps[key]),
    )
  )
}

/**
 * ⌘J (Ctrl+J outside Apple systems) opens and closes the side panel, as it toggles a panel in a
 * code editor: a letter, since a sign such as the period sits behind Shift on some keyboards,
 * AZERTY among them.
 */
const DEFAULT_SHORTCUT_KEY = "J"

export type SidePanelHostProviderProps = {
  /**
   * The key that opens and closes the panel with the system's command key: `J` by default, for
   * ⌘J on an Apple system and Ctrl+J elsewhere. With `null`, the panel has no shortcut.
   */
  shortcutKey?: string | null
  children: ReactNode
}

/**
 * Holds the tabs the side panels register, for the host that shows them. Its shortcut works from
 * anywhere on the page, a field included: it closes the panel, every tab with it, and opens it
 * again on the tab that was in front last, else on the page's default opener, else on the first
 * thing the page can open in it.
 */
export function SidePanelHostProvider({
  shortcutKey: givenShortcutKey = DEFAULT_SHORTCUT_KEY,
  children,
}: SidePanelHostProviderProps) {
  const shortcutKey = givenShortcutKey ?? undefined
  const [state, setState] = useState<TabsState>({
    tabs: [],
    activeTabId: null,
    lastActiveTabId: null,
    isClosingAll: false,
    focusRequest: null,
  })
  const [bodies, setBodies] = useState<ReadonlyMap<string, HTMLElement>>(new Map())
  const [openers, setOpeners] = useState<SidePanelOpener[]>([])
  // Tabs whose owner unmounted: removed in a microtask, unless the same id registers meanwhile.
  const pendingRemovals = useRef(new Set<string>())
  // Openers whose page unmounted: removed in a microtask, unless the same id registers meanwhile.
  const pendingOpenerRemovals = useRef(new Set<string>())
  // The bar's button that shows the panel, while it is on the page: the panel's own row hides it.
  const barButtonRef = useRef<HTMLButtonElement | null>(null)
  const setBarButton = useCallback((element: HTMLButtonElement | null) => {
    barButtonRef.current = element
  }, [])
  const focusBarButton = useCallback(() => barButtonRef.current?.focus(), [])

  const remove = useCallback((id: string) => {
    setState((previous) => {
      const tabs = previous.tabs.filter((tab) => tab.id !== id)
      return {
        ...previous,
        tabs,
        activeTabId:
          previous.activeTabId === id ? neighbourOf(previous.tabs, id) : previous.activeTabId,
        lastActiveTabId: previous.isClosingAll
          ? previous.lastActiveTabId
          : (previous.activeTabId ?? previous.lastActiveTabId),
        // The close-all ends with the panel, or with a tab whose owner keeps it open.
        isClosingAll: previous.isClosingAll && tabs.length > 0,
      }
    })
  }, [])

  // Stable, so that an owner registering in an effect keyed on `register` does not register again
  // each time the tabs change.
  const register = useCallback(
    (tab: SidePanelTab) => {
      // An owner that mounts again in the same commit, as a page does across a navigation.
      const isRemount = pendingRemovals.current.delete(tab.id)
      setState((previous) => {
        const isKnown = previous.tabs.some((known) => known.id === tab.id)
        // The tab keeps its place and its active state, and asks no focus: nothing opened.
        if (isRemount && isKnown) {
          return {
            ...previous,
            tabs: previous.tabs.map((known) => (known.id === tab.id ? tab : known)),
          }
        }
        return {
          ...previous,
          tabs: isKnown
            ? previous.tabs.map((known) => (known.id === tab.id ? tab : known))
            : [...previous.tabs, tab],
          // A tab that opens ends a close-all an owner held back, as one that asks first does.
          isClosingAll: false,
          activeTabId: tab.takesFocus ? tab.id : (previous.activeTabId ?? tab.id),
          focusRequest: tab.takesFocus
            ? { id: tab.id, count: (previous.focusRequest?.count ?? 0) + 1 }
            : previous.focusRequest,
        }
      })
      return () => {
        pendingRemovals.current.add(tab.id)
        queueMicrotask(() => {
          if (!pendingRemovals.current.delete(tab.id)) return
          remove(tab.id)
        })
      }
    },
    [remove],
  )

  const update = useCallback((tab: SidePanelTab) => {
    setState((previous) => ({
      ...previous,
      tabs: previous.tabs.map((known) => (known.id === tab.id ? tab : known)),
    }))
  }, [])

  const activate = useCallback((id: string) => {
    // A tab that is not open stays closed: the panel shows only the tabs it has.
    setState((previous) =>
      previous.tabs.some((tab) => tab.id === id)
        ? { ...previous, activeTabId: id, isClosingAll: false }
        : previous,
    )
  }, [])

  // Stable, as `activate` is: an owner calls it where the person picks what its tab shows.
  const show = useCallback((id: string) => {
    setState((previous) =>
      previous.tabs.some((tab) => tab.id === id)
        ? {
            ...previous,
            activeTabId: id,
            isClosingAll: false,
            focusRequest: { id, count: (previous.focusRequest?.count ?? 0) + 1 },
          }
        : previous,
    )
  }, [])

  // Stable, as `register` is. An opener whose page mounts again in the same commit keeps its
  // place: it leaves in a microtask, unless the same id registers meanwhile.
  const registerOpener = useCallback((opener: SidePanelOpener) => {
    pendingOpenerRemovals.current.delete(opener.id)
    setOpeners((previous) =>
      previous.some((known) => known.id === opener.id)
        ? previous.map((known) => (known.id === opener.id ? opener : known))
        : [...previous, opener],
    )
    return () => {
      pendingOpenerRemovals.current.add(opener.id)
      queueMicrotask(() => {
        if (!pendingOpenerRemovals.current.delete(opener.id)) return
        setOpeners((previous) => previous.filter((known) => known.id !== opener.id))
      })
    }
  }, [])

  // Stable too. An update that changes nothing the menu shows leaves the openers as they are, or
  // each update would render the page again, which would update its opener again.
  const updateOpener = useCallback((opener: SidePanelOpener) => {
    setOpeners((previous) => {
      const known = previous.find((candidate) => candidate.id === opener.id)
      const isUnchanged =
        known === undefined ||
        (isSameNode(known.title, opener.title) &&
          isSameNode(known.icon, opener.icon) &&
          isSameNode(known.shortcut, opener.shortcut) &&
          known.isDefault === opener.isDefault &&
          known.open === opener.open)
      return isUnchanged
        ? previous
        : previous.map((candidate) => (candidate.id === opener.id ? opener : candidate))
    })
  }, [])

  const setBody = useCallback((id: string, element: HTMLElement | null) => {
    setBodies((previous) => {
      if ((previous.get(id) ?? null) === element) return previous
      const next = new Map(previous)
      if (element) next.set(id, element)
      else next.delete(id)
      return next
    })
  }, [])

  const closeAll = () => {
    // Recorded once, before the first tab leaves: the tab in front changes as each one does.
    setState((previous) => ({
      ...previous,
      lastActiveTabId: previous.activeTabId ?? previous.tabs[0]?.id ?? previous.lastActiveTabId,
      isClosingAll: previous.tabs.length > 0,
    }))
    for (const tab of state.tabs) tab.onClose()
  }

  /** Closes the open panel, or opens it again; says whether it did either. */
  const toggle = () => {
    if (state.tabs.length > 0) {
      closeAll()
      return true
    }
    const opener =
      openers.find((candidate) => candidate.id === state.lastActiveTabId) ??
      openers.find((candidate) => candidate.isDefault) ??
      openers[0]
    opener?.open()
    return opener !== undefined
  }
  const toggleByShortcut = useEffectEvent(toggle)
  // The shortcut is a key of the window, which an effect subscribes to.
  useEffect(() => {
    if (!shortcutKey) return
    const handleKeyDown = (event: KeyboardEvent) => {
      const hasModifier = isApplePlatform() ? event.metaKey : event.ctrlKey
      const isShortcutKey = event.key.toUpperCase() === shortcutKey.toUpperCase()
      if (!hasModifier || event.altKey || event.shiftKey || !isShortcutKey) return
      // A page with nothing to show in the panel leaves the keys to the browser.
      if (toggleByShortcut()) event.preventDefault()
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [shortcutKey])

  const value: SidePanelHostState = {
    tabs: state.tabs,
    activeTabId: state.activeTabId,
    register,
    update,
    activate,
    show,
    bodyOf: (id) => bodies.get(id) ?? null,
    setBody,
    focusRequest: state.focusRequest,
    openers,
    registerOpener,
    updateOpener,
    closeAll,
    toggle,
    setBarButton,
    focusBarButton,
    shortcutKey,
  }

  return <SidePanelHostContext.Provider value={value}>{children}</SidePanelHostContext.Provider>
}
