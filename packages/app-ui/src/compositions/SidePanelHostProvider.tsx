import { type ReactNode, useCallback, useRef, useState } from "react"
import {
  SidePanelHostContext,
  type SidePanelHostState,
  type SidePanelOpener,
  type SidePanelTab,
} from "./side-panel-host-context"

type TabsState = {
  tabs: SidePanelTab[]
  activeTabId: string | null
  focusRequest: SidePanelHostState["focusRequest"]
}

/** The tab that comes in front when the active one leaves: its left neighbour, else the next. */
function neighbourOf(tabs: SidePanelTab[], id: string) {
  const index = tabs.findIndex((tab) => tab.id === id)
  const remaining = tabs.filter((tab) => tab.id !== id)
  return remaining[Math.max(index - 1, 0)]?.id ?? null
}

/** Holds the tabs the side panels register, for the host that shows them. */
export function SidePanelHostProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<TabsState>({
    tabs: [],
    activeTabId: null,
    focusRequest: null,
  })
  const [bodies, setBodies] = useState<ReadonlyMap<string, HTMLElement>>(new Map())
  const [openers, setOpeners] = useState<SidePanelOpener[]>([])
  // Tabs whose owner unmounted: removed in a microtask, unless the same id registers meanwhile.
  const pendingRemovals = useRef(new Set<string>())

  const remove = useCallback((id: string) => {
    setState((previous) => ({
      ...previous,
      tabs: previous.tabs.filter((tab) => tab.id !== id),
      activeTabId:
        previous.activeTabId === id ? neighbourOf(previous.tabs, id) : previous.activeTabId,
    }))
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
          tabs: isKnown
            ? previous.tabs.map((known) => (known.id === tab.id ? tab : known))
            : [...previous.tabs, tab],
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
      previous.tabs.some((tab) => tab.id === id) ? { ...previous, activeTabId: id } : previous,
    )
  }, [])

  // Stable, as `register` is. An opener that registers again with what it shows changed keeps its
  // place: the one it replaces leaves in a microtask, and only if it is still there.
  const registerOpener = useCallback((opener: SidePanelOpener) => {
    setOpeners((previous) =>
      previous.some((known) => known.id === opener.id)
        ? previous.map((known) => (known.id === opener.id ? opener : known))
        : [...previous, opener],
    )
    return () => {
      queueMicrotask(() => setOpeners((previous) => previous.filter((known) => known !== opener)))
    }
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

  const value: SidePanelHostState = {
    tabs: state.tabs,
    activeTabId: state.activeTabId,
    register,
    update,
    activate,
    bodyOf: (id) => bodies.get(id) ?? null,
    setBody,
    focusRequest: state.focusRequest,
    openers,
    registerOpener,
  }

  return <SidePanelHostContext.Provider value={value}>{children}</SidePanelHostContext.Provider>
}
