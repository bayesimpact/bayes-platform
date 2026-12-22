import { TabsList, TabsTrigger } from "@bayes-platform/app-ui/components/tabs"
import { useLingui } from "@lingui/react/macro"
import { cn } from "cn"
import {
  BracesIcon,
  CpuIcon,
  LibraryIcon,
  type LucideIcon,
  PlugIcon,
  Settings2Icon,
  WorkflowIcon,
  WrenchIcon,
} from "lucide-react"
import { useState } from "react"
import type { SettingsTab } from "../settings-tabs"

/** The picture of each section, which stands for it while the panel is too narrow for its name. */
const TAB_ICONS = {
  general: Settings2Icon,
  model: CpuIcon,
  sources: LibraryIcon,
  tools: WrenchIcon,
  output: BracesIcon,
  mcp: PlugIcon,
  subAgents: WorkflowIcon,
} satisfies Record<SettingsTab, LucideIcon>

export type SettingsAction = {
  icon: LucideIcon
  label: string
  onClick: () => void
}

export type SettingsTabsNavProps = {
  /** The full editor also opens sheets, next to the tabs but outside the tablist. */
  actions?: SettingsAction[] | undefined
  /** The tabs of the agent, each with its name. */
  tabs: { value: SettingsTab; label: string }[]
  /** The tab on screen. */
  shownTab: SettingsTab
}

/**
 * How the person moves between the sections of the settings: one line of tabs, every section in
 * sight at any width the person gives the panel. The rules are strict, so nothing moves under
 * the pointer and the line never breaks:
 * - a tab is its picture, and the pictures keep their place;
 * - one tab is named, with its background and its name, in its own place after the pictures:
 *   the tab the pointer rests on or the keyboard reaches, else the tab on screen, which says
 *   both where the person is and where else they can go. The background slides from tab to tab
 *   and a new name slides in, unless the person asks for less motion, and the name of a tab not
 *   on screen is dimmed;
 * - a name never wraps: it shortens, at the panel's narrowest;
 * - every tab shows its name beside its picture only in a panel wide enough for eight names in
 *   every language (64rem), where the line spans the panel and each tab takes the room of its
 *   own name, with no name after it.
 * It reads the panel's width with a container query. Each tab keeps its name in the page for
 * screen readers, so the name after the pictures is hidden from them. The line has a name of its
 * own, apart from the row of tabs of the side panel it sits in.
 */
export function SettingsTabsNav({ tabs, shownTab, actions }: SettingsTabsNavProps) {
  const { t } = useLingui()
  // The tab the pointer rests on or the keyboard reaches, whose name shows in place of the name
  // of the tab on screen.
  const [pointedTab, setPointedTab] = useState<SettingsTab | null>(null)
  const [pointedAction, setPointedAction] = useState<string | null>(null)
  const namedIndex = tabs.findIndex((tab) => tab.value === (pointedTab ?? shownTab))
  const namedTab = tabs[namedIndex]
  return (
    <div className={cn("@container", actions && "max-w-3xl")}>
      <div className={cn("flex items-center gap-2", actions && "flex-wrap")}>
        <div
          className={cn(
            actions
              ? "flex max-w-full items-center overflow-x-auto rounded-lg bg-muted"
              : "contents",
          )}
        >
          <TabsList
            aria-label={t({
              message: "Sections of the settings",
              comment: "The line of tabs of the agent's settings: General, Model, Tools…",
            })}
            className={cn(
              "relative max-w-full flex-none @5xl:w-full @5xl:flex-auto",
              actions && "max-w-none",
            )}
            onPointerLeave={() => setPointedTab(null)}
          >
            {/* The background of the named tab, drawn under the tabs, which takes the place of the
              tab on screen's own until the panel shows every name. */}
            <span
              aria-hidden
              // Each tab is 2rem wide while it shows its picture alone: the background moves a step
              // per tab before the named one, whatever the number of tabs.
              style={{ "--named-tab-offset": `${Math.max(0, namedIndex) * 2}rem` }}
              className="absolute top-1/2 left-0.75 h-6.25 w-8 translate-x-(--named-tab-offset) -translate-y-1/2 rounded-md bg-background shadow-sm transition-transform duration-200 ease-out motion-reduce:transition-none dark:border dark:border-input dark:bg-input/30 @5xl:hidden"
            />
            {tabs.map((tab) => {
              const Icon = TAB_ICONS[tab.value]
              return (
                <TabsTrigger
                  key={tab.value}
                  value={tab.value}
                  onPointerEnter={() => setPointedTab(tab.value)}
                  onFocus={() => setPointedTab(tab.value)}
                  onBlur={() => setPointedTab(null)}
                  className="w-8 flex-none px-0 @max-5xl:data-active:bg-transparent @max-5xl:data-active:shadow-none dark:@max-5xl:data-active:border-transparent dark:@max-5xl:data-active:bg-transparent @5xl:w-auto @5xl:min-w-0 @5xl:flex-auto @5xl:px-2"
                >
                  <Icon aria-hidden />
                  <span className="sr-only @5xl:not-sr-only @5xl:truncate">{tab.label}</span>
                </TabsTrigger>
              )
            })}
          </TabsList>
          {actions?.length ? (
            <div className="flex shrink-0 items-center border-l px-0.5">
              {actions.map(({ label, icon: Icon, onClick }) => (
                <button
                  type="button"
                  key={label}
                  aria-haspopup="dialog"
                  aria-label={label}
                  title={label}
                  className="inline-flex h-6.5 w-8 items-center justify-center rounded-md text-foreground/60 hover:bg-background hover:text-foreground hover:shadow-sm focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                  onPointerEnter={() => setPointedAction(label)}
                  onPointerLeave={() => setPointedAction(null)}
                  onFocus={() => setPointedAction(label)}
                  onBlur={() => setPointedAction(null)}
                  onClick={onClick}
                >
                  <Icon aria-hidden className="size-4" />
                </button>
              ))}
            </div>
          ) : null}
        </div>
        {namedTab ? (
          <span
            key={pointedAction ?? namedTab.value}
            aria-hidden
            className={cn(
              "min-w-0 truncate font-medium text-sm duration-200 animate-in fade-in slide-in-from-left-1 motion-reduce:animate-none @5xl:hidden",
              (pointedAction || namedTab.value !== shownTab) && "text-muted-foreground",
            )}
          >
            {pointedAction ?? namedTab.label}
          </span>
        ) : null}
      </div>
    </div>
  )
}
