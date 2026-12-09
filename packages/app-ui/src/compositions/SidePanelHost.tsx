import { SidePanelFrame } from "@bayes-platform/app-ui/compositions/SidePanelFrame"
import { SidePanelTabList } from "@bayes-platform/app-ui/compositions/SidePanelTabList"
import {
  SidePanelHostContext,
  type SidePanelHostState,
  type SidePanelTab,
} from "@bayes-platform/app-ui/compositions/side-panel-host-context"
import {
  type RefObject,
  useContext,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
} from "react"

/** Whether the focus is nowhere, as when the element that had it left the page. */
const isFocusLost = () =>
  document.activeElement === null || document.activeElement === document.body

type UseTabsFocusOptions = {
  tabs: SidePanelTab[]
  activeTabId: string | null
  focusRequest: SidePanelHostState["focusRequest"]
  panelRef: RefObject<HTMLElement | null>
  /** Gives the focus to the bar's button that shows the panel, when nothing else is left. */
  focusBarButton: () => void
  focusTab: (id: string) => void
}

/** Whether what had the focus is still a place on the page it can go back to. */
const isStillOnPage = (element: Element | undefined): element is HTMLElement =>
  element instanceof HTMLElement && element.isConnected

/**
 * The focus rules of the tabs. A tab the person opened takes the focus. A tab that closes with
 * the focus in it leaves the focus to the tab in front; the last one gives it back to what
 * opened it, once the panel is gone and the page behind it no longer inert. When what opened it
 * left the page, as the bar's button does while the panel shows, the focus goes to that button,
 * back in the bar, rather than nowhere.
 */
function useTabsFocus({
  tabs,
  activeTabId,
  focusRequest,
  panelRef,
  focusBarButton,
  focusTab,
}: UseTabsFocusOptions) {
  // What had the focus, outside the panel, when each tab opened.
  const openers = useRef(new Map<string, Element>())
  const shownTabIds = useRef<string[]>([])
  // The focus is outside React: what has it when a tab opens, before the tab takes it, is where
  // it goes back. A tab opened from inside the panel goes back where the panel's last tab does.
  useLayoutEffect(() => {
    const focused = document.activeElement
    const isOnPage = !isFocusLost() && focused !== null && !panelRef.current?.contains(focused)
    for (const tab of tabs) {
      if (openers.current.has(tab.id)) continue
      const opener = isOnPage ? focused : [...openers.current.values()].at(-1)
      if (opener) openers.current.set(tab.id, opener)
    }
  }, [tabs, panelRef])

  const settleFocus = useEffectEvent((closedIds: string[]) => {
    // A close-all closes several tabs at once: the first whose opener is still there gives it back.
    const opener = closedIds.map((id) => openers.current.get(id)).find(isStillOnPage)
    for (const id of closedIds) openers.current.delete(id)
    if (!isFocusLost()) return
    if (activeTabId !== null) focusTab(activeTabId)
    else if (opener) opener.focus()
    else focusBarButton()
  })
  // The focus is outside React: it leaves with a tab that closes, after the commit that removes
  // the tab and, for the last one, the panel and the inert page behind it.
  useEffect(() => {
    const closedIds = shownTabIds.current.filter((id) => !tabs.some((tab) => tab.id === id))
    shownTabIds.current = tabs.map((tab) => tab.id)
    if (closedIds.length > 0) settleFocus(closedIds)
  }, [tabs])

  const requestCount = focusRequest?.count
  const takeFocus = useEffectEvent(() => {
    if (focusRequest) focusTab(focusRequest.id)
  })
  // The focus is outside React: the tab a person opened takes it, at each request.
  useEffect(() => {
    if (requestCount !== undefined) takeFocus()
  }, [requestCount])
}

type FocusOverCoveredPageProps = {
  isCoveringPage: boolean
  panelRef: RefObject<HTMLElement | null>
  onCover: () => void
}

/**
 * Brings the focus into the panel when the panel covers the page, which turns inert behind it,
 * though the page opened the tab by itself: else the keyboard is left behind it.
 */
function FocusOverCoveredPage({ isCoveringPage, panelRef, onCover }: FocusOverCoveredPageProps) {
  const cover = useEffectEvent(() => {
    if (!panelRef.current?.contains(document.activeElement)) onCover()
  })
  // The focus is outside React: it follows the panel as it starts covering the page.
  useEffect(() => {
    if (isCoveringPage) cover()
  }, [isCoveringPage])
  return null
}

type SidePanelTabBodyProps = {
  tab: SidePanelTab
  ids: { tab: string; panel: string }
  isActive: boolean
  setBody: SidePanelHostState["setBody"]
}

/**
 * The body of a tab, which its tab labels: the panel's description as its first line, then the
 * element in which the tab's owner renders what the panel holds. Hidden while another tab is in
 * front, it keeps what it holds.
 */
function SidePanelTabBody({ tab, ids, isActive, setBody }: SidePanelTabBodyProps) {
  return (
    <div
      id={ids.panel}
      role="tabpanel"
      aria-labelledby={ids.tab}
      hidden={!isActive}
      className="flex min-h-0 flex-1 flex-col"
    >
      {tab.description ? (
        <p className="px-4 pt-3 text-sm text-muted-foreground">{tab.description}</p>
      ) : null}
      <div ref={(element) => setBody(tab.id, element)} className="flex min-h-0 flex-1 flex-col" />
    </div>
  )
}

/**
 * The side panel of an app's shell, full height beside the page's column: one tab per panel the
 * page renders, in a row at the top. It owns what is the panel's as a whole, from its frame: its
 * width, its menu and its edge, its full screen, the folding of the sidebar, the page it covers
 * below a laptop's width, and Escape, which closes the tab in front. Each tab's owner renders its
 * body into the tab, through a portal. It shows nothing while no panel is open.
 */
export function SidePanelHost() {
  const host = useContext(SidePanelHostContext)
  const tabs = host?.tabs ?? []
  const activeTabId = host?.activeTabId ?? null
  const panelRef = useRef<HTMLElement>(null)
  const idPrefix = useId()
  // A tab's id may be a URL: encoded, it holds no space, which an element's id may not.
  const idsOf = (tabId: string) => ({
    tab: `${idPrefix}-tab-${encodeURIComponent(tabId)}`,
    panel: `${idPrefix}-panel-${encodeURIComponent(tabId)}`,
  })
  const focusTab = (id: string) => document.getElementById(idsOf(id).tab)?.focus()
  useTabsFocus({
    tabs,
    activeTabId,
    focusRequest: host?.focusRequest ?? null,
    panelRef,
    focusBarButton: () => host?.focusBarButton(),
    focusTab,
  })

  const [firstTab] = tabs
  if (!host || !firstTab) return null
  const activeTab = tabs.find((tab) => tab.id === activeTabId) ?? firstTab
  return (
    <SidePanelFrame
      ref={panelRef}
      labelledBy={idsOf(activeTab.id).tab}
      onEscape={activeTab.onClose}
      // The frame reads them as it opens, with its first tab: the panel's width is shared.
      initialPreset={firstTab.initialPreset}
      onWidthChosen={() => {
        for (const tab of tabs) tab.onWidthChosen?.()
      }}
      header={({ widthControl, isCoveringPage }) => (
        <>
          <SidePanelTabList
            tabs={tabs}
            activeTabId={activeTab.id}
            onActivate={host.activate}
            onCloseAll={host.closeAll}
            openers={host.openers}
            widthControl={widthControl}
            idsOf={idsOf}
            shortcutKey={host.shortcutKey}
          />
          <FocusOverCoveredPage
            isCoveringPage={isCoveringPage}
            panelRef={panelRef}
            onCover={() => focusTab(activeTab.id)}
          />
        </>
      )}
    >
      {tabs.map((tab) => (
        <SidePanelTabBody
          key={tab.id}
          tab={tab}
          ids={idsOf(tab.id)}
          isActive={tab.id === activeTab.id}
          setBody={host.setBody}
        />
      ))}
    </SidePanelFrame>
  )
}
