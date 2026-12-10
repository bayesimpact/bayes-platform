import { Button } from "@bayes-platform/app-ui/components/button"
import { Tabs, TabsList, TabsTrigger } from "@bayes-platform/app-ui/components/tabs"
import { Tooltip, TooltipContent, TooltipTrigger } from "@bayes-platform/app-ui/components/tooltip"
import { ariaKeyShortcutsOf, ShortcutKeys } from "@bayes-platform/app-ui/compositions/ShortcutKeys"
import { SidePanelControlsMenu } from "@bayes-platform/app-ui/compositions/SidePanelControlsMenu"
import { SidePanelMoreTabsMenu } from "@bayes-platform/app-ui/compositions/SidePanelMoreTabsMenu"
import { SidePanelOpenMenu } from "@bayes-platform/app-ui/compositions/SidePanelOpenMenu"
import type {
  SidePanelOpener,
  SidePanelTab,
} from "@bayes-platform/app-ui/compositions/side-panel-host-context"
import type { SidePanelWidthControl } from "@bayes-platform/app-ui/compositions/use-side-panel-width"
import { useTabOverflow } from "@bayes-platform/app-ui/compositions/use-tab-overflow"
import { useLingui } from "@lingui/react/macro"
import { XIcon } from "lucide-react"
import { type ReactNode, useEffect, useRef, useState } from "react"

/**
 * A tab's title, cut short past its width, and whole in a tooltip only when it is cut: a title
 * that shows whole needs no tooltip. The tooltip is on the title, not the tab: a tab the person
 * opens takes the focus, which would open a tooltip that Escape closes before the tab. The tab's
 * name is the whole title already.
 */
function TabTitle({ title }: { title: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false)
  const titleRef = useRef<HTMLSpanElement>(null)
  return (
    <Tooltip
      open={isOpen}
      onOpenChange={(next) => {
        const element = titleRef.current
        const isCut = element !== null && element.scrollWidth > element.clientWidth
        setIsOpen(next && isCut)
      }}
    >
      <TooltipTrigger render={<span ref={titleRef} className="max-w-48 truncate" />}>
        {title}
      </TooltipTrigger>
      <TooltipContent side="bottom">{title}</TooltipContent>
    </Tooltip>
  )
}

export type SidePanelTabListProps = {
  tabs: SidePanelTab[]
  activeTabId: string | null
  onActivate: (id: string) => void
  /** Closes the panel, every tab with it. */
  onCloseAll: () => void
  /**
   * What the page can open in the panel, behind the « + » button: the button hides while every
   * one of them is open, or there is none.
   */
  openers: SidePanelOpener[]
  /** The panel's width and how to change it, `null` where the panel has one width. */
  widthControl: SidePanelWidthControl | null
  /** The ids of a tab's element and of its body's, by which each names the other. */
  idsOf: (tabId: string) => { tab: string; panel: string }
  /** The letter that opens and closes the panel with the system's command key, if any. */
  shortcutKey?: string
}

/**
 * The row of tabs at the top of the side panel, at the height of the page's top bar: each tab
 * shows its title, cut short and then whole in a tooltip, and its close button. The row never scrolls:
 * the tabs that fit show, the one in front always among them, and the « More tabs » button after
 * them lists the others, as in Claude Desktop. The « + » menu of what the page can open in the
 * panel follows the tabs. The row ends with one button, whose popover holds the panel's widths
 * and the line that closes the panel, every tab; where the panel has one width, a plain button
 * closes it.
 */
export function SidePanelTabList({
  tabs,
  activeTabId,
  onActivate,
  onCloseAll,
  openers,
  widthControl,
  idsOf,
  shortcutKey,
}: SidePanelTabListProps) {
  const { t } = useLingui()
  // The « + » menu shows while it has something left to open.
  const hasMoreToOpen = openers.some((opener) => !tabs.some((tab) => tab.id === opener.id))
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
            // Named by its own text, then by its tab's title: "Close the tab Memory".
            const closeId = `${ids.tab}-close`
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
                  <TabTitle title={tab.title} />
                </TabsTrigger>
                <Button
                  id={closeId}
                  variant="ghost"
                  size="icon-xs"
                  aria-labelledby={`${closeId} ${ids.tab}`}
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
        {/* Right after the tabs, as in a browser: the room it takes is not the tabs'. */}
        {hasMoreToOpen ? (
          <div data-side-panel-reserved className="flex shrink-0">
            <SidePanelOpenMenu openers={openers} tabs={tabs} />
          </div>
        ) : null}
      </Tabs>
      {widthControl ? (
        <SidePanelControlsMenu
          width={widthControl}
          onClose={onCloseAll}
          shortcutKey={shortcutKey}
        />
      ) : (
        // With one width, closing is the panel's one control: a plain button, whose tooltip
        // names the panel's shortcut.
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t`Close the panel`}
                aria-keyshortcuts={shortcutKey ? ariaKeyShortcutsOf(shortcutKey) : undefined}
                onClick={onCloseAll}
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
      )}
    </div>
  )
}
