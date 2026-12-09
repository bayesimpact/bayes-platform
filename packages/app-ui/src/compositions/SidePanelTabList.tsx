import { Button } from "@bayes-platform/app-ui/components/button"
import { Kbd, KbdGroup } from "@bayes-platform/app-ui/components/kbd"
import { Tabs, TabsList, TabsTrigger } from "@bayes-platform/app-ui/components/tabs"
import { Tooltip, TooltipContent, TooltipTrigger } from "@bayes-platform/app-ui/components/tooltip"
import { SidePanelMoreTabsMenu } from "@bayes-platform/app-ui/compositions/SidePanelMoreTabsMenu"
import { SidePanelOpenMenu } from "@bayes-platform/app-ui/compositions/SidePanelOpenMenu"
import type {
  SidePanelOpener,
  SidePanelTab,
} from "@bayes-platform/app-ui/compositions/side-panel-host-context"
import { isApplePlatform } from "@bayes-platform/frontend-lib"
import { useLingui } from "@lingui/react/macro"
import { XIcon } from "lucide-react"
import { type ReactNode, useEffect, useRef } from "react"
import { useTabOverflow } from "./use-tab-overflow"

export type SidePanelTabListProps = {
  tabs: SidePanelTab[]
  activeTabId: string | null
  onActivate: (id: string) => void
  /** What the page can open in the panel, behind the « + » button: none hides the button. */
  openers: SidePanelOpener[]
  /** The panel's width menu, `null` where the panel has one width. */
  widthMenu: ReactNode
  /** The ids of a tab's element and of its body's, by which each names the other. */
  idsOf: (tabId: string) => { tab: string; panel: string }
  /** The letter that opens and closes the panel with the system's command key, if any. */
  shortcutKey?: string
}

/** The keys of the panel's shortcut: ⌘ on an Apple system, Ctrl elsewhere, then its letter. */
function ShortcutKeys({ letter }: { letter: string }) {
  const { t } = useLingui()
  const modifier = isApplePlatform()
    ? "⌘"
    : t({ message: "Ctrl", comment: "The Control key of a keyboard" })
  return (
    <KbdGroup>
      <Kbd>{modifier}</Kbd>
      <Kbd>{letter.toUpperCase()}</Kbd>
    </KbdGroup>
  )
}

/**
 * The row of tabs at the top of the side panel, at the height of the page's top bar: each tab
 * shows its title, cut short and whole in a tooltip, and its close button. The row never scrolls:
 * the tabs that fit show, the one in front always among them, and the « More tabs » button after
 * them lists the others, as in Claude Desktop. The row ends with the « + » menu of what the page
 * can open in the panel, the width menu and the button that closes the panel, every tab.
 */
export function SidePanelTabList({
  tabs,
  activeTabId,
  onActivate,
  openers,
  widthMenu,
  idsOf,
  shortcutKey,
}: SidePanelTabListProps) {
  const { t } = useLingui()
  const listRef = useRef<HTMLDivElement>(null)
  const { areaRef, visibleIds } = useTabOverflow(
    tabs.map((tab) => tab.id),
    activeTabId,
  )
  const visibleTabs = visibleIds.flatMap((id) => tabs.filter((tab) => tab.id === id))
  const hiddenTabs = tabs.filter((tab) => !visibleIds.includes(tab.id))
  // Whether the person picked the tab in front from « More tabs »: it takes the focus then.
  const isFocusAskedRef = useRef(false)
  // The focus is outside React: a tab that comes in front by a shortcut or a menu takes it when
  // it was in the row, or when the person picked the tab from « More tabs », so that no focus
  // ring stays on a tab behind.
  useEffect(() => {
    if (activeTabId === null) return
    const isFocusAsked = isFocusAskedRef.current
    isFocusAskedRef.current = false
    const list = listRef.current
    const activeTab = list?.querySelector('[role="tab"][aria-selected="true"]')
    if (!(activeTab instanceof HTMLElement)) return
    if (!isFocusAsked && !list?.contains(document.activeElement)) return
    if (document.activeElement !== activeTab) activeTab.focus()
  }, [activeTabId])

  return (
    <div className="flex h-12 shrink-0 items-center gap-1 border-b pr-2">
      <Tabs
        value={activeTabId}
        onValueChange={(value) => {
          if (typeof value === "string") onActivate(value)
        }}
        ref={areaRef}
        className="min-w-0 flex-1 items-center gap-1 data-horizontal:flex-row"
      >
        <TabsList
          ref={listRef}
          variant="line"
          className="min-w-0 shrink justify-start gap-1 overflow-x-clip px-2"
        >
          {visibleTabs.map((tab) => {
            const ids = idsOf(tab.id)
            return (
              <div
                key={tab.id}
                data-side-panel-tab={tab.id}
                className="flex shrink-0 items-center rounded-md pr-0.5 hover:bg-muted has-data-active:bg-muted"
              >
                <TabsTrigger
                  value={tab.id}
                  id={ids.tab}
                  aria-controls={ids.panel}
                  className="flex-none after:hidden"
                >
                  {/* On the title, not the tab: a tab the person opens takes the focus, which
                  would open a tooltip that Escape closes before the tab. The tab's name is the
                  whole title already. */}
                  <Tooltip>
                    <TooltipTrigger render={<span className="max-w-48 truncate" />}>
                      {tab.title}
                    </TooltipTrigger>
                    <TooltipContent side="bottom">{tab.title}</TooltipContent>
                  </Tooltip>
                </TabsTrigger>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={t({
                    message: "Close the tab",
                    comment: "The button on a tab of the side panel, which closes that tab alone",
                  })}
                  onClick={tab.onClose}
                >
                  <XIcon aria-hidden />
                </Button>
              </div>
            )
          })}
        </TabsList>
        {hiddenTabs.length > 0 ? (
          <SidePanelMoreTabsMenu
            tabs={hiddenTabs}
            onChoose={(id) => {
              isFocusAskedRef.current = true
              onActivate(id)
            }}
          />
        ) : null}
      </Tabs>
      <div className="flex shrink-0 items-center gap-1">
        {openers.length > 0 ? <SidePanelOpenMenu openers={openers} tabs={tabs} /> : null}
        {widthMenu}
        {/* The tooltip names the panel's shortcut, which closes it and opens it again. */}
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t`Close the panel`}
                aria-keyshortcuts={
                  shortcutKey
                    ? `${isApplePlatform() ? "Meta" : "Control"}+${shortcutKey.toUpperCase()}`
                    : undefined
                }
                onClick={() => {
                  for (const tab of tabs) tab.onClose()
                }}
              />
            }
          >
            <XIcon aria-hidden />
          </TooltipTrigger>
          <TooltipContent side="bottom">
            {t`Close the panel`}
            {shortcutKey ? <ShortcutKeys letter={shortcutKey} /> : null}
          </TooltipContent>
        </Tooltip>
      </div>
    </div>
  )
}
