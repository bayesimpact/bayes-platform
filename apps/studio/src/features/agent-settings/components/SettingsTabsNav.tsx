import { TabsList, TabsTrigger } from "@bayes-platform/app-ui/components/tabs"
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

export type SettingsTabsNavProps = {
  /** The tabs of the agent, each with its name. */
  tabs: { value: SettingsTab; label: string }[]
  /** The tab on screen. */
  shownTab: SettingsTab
}

/**
 * How the person moves between the sections of the settings: one line of tabs, every section in
 * sight at any width the person gives the panel. The rules are strict, so the line never breaks:
 * - a tab is its picture, and one tab at a time unfolds its name beside it: the tab the pointer
 *   rests on or the keyboard reaches, else the tab on screen, which says both where the person
 *   is and where else they can go. The names slide, unless the person asks for less motion;
 * - the line takes the room of its tabs, and the tab that names itself the room of its name;
 * - a name never wraps: it shortens before a tab leaves the line, at the panel's narrowest;
 * - every tab shows its name only in a panel wide enough for eight names in every language
 *   (64rem), where the line spans the panel and each tab takes the room of its own name.
 * It reads the panel's width with a container query. A folded name stays in the page, so each
 * tab keeps its name for screen readers.
 */
export function SettingsTabsNav({ tabs, shownTab }: SettingsTabsNavProps) {
  // The tab the pointer rests on or the keyboard reaches, which names itself in place of the
  // tab on screen.
  const [pointedTab, setPointedTab] = useState<SettingsTab | null>(null)
  const namedTab = pointedTab ?? shownTab
  return (
    <div className="@container">
      <TabsList className="max-w-full @5xl:w-full" onPointerLeave={() => setPointedTab(null)}>
        {tabs.map((tab) => {
          const Icon = TAB_ICONS[tab.value]
          return (
            <TabsTrigger
              key={tab.value}
              value={tab.value}
              data-named={tab.value === namedTab || undefined}
              onPointerEnter={() => setPointedTab(tab.value)}
              onFocus={() => setPointedTab(tab.value)}
              onBlur={() => setPointedTab(null)}
              className="group/tab flex-none gap-0 px-1 data-active:min-w-0 data-active:flex-initial data-named:px-2 motion-reduce:transition-none @5xl:min-w-0 @5xl:flex-auto @5xl:px-2 @5xl:data-active:flex-auto"
            >
              <Icon aria-hidden />
              {/* Folded to no width, the name unfolds beside the picture. */}
              <span className="ml-0 max-w-0 overflow-hidden whitespace-nowrap transition-all duration-200 group-data-active/tab:text-ellipsis group-data-named/tab:ml-1.5 group-data-named/tab:max-w-40 motion-reduce:transition-none @5xl:ml-1.5 @5xl:max-w-none @5xl:text-ellipsis">
                {tab.label}
              </span>
            </TabsTrigger>
          )
        })}
      </TabsList>
    </div>
  )
}
