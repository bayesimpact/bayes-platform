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
}

/**
 * How the person moves between the sections of the settings: one line of tabs, every section in
 * sight at any width the person gives the panel. The rules are strict, so the line never breaks:
 * - a tab is its picture, and the tab on screen alone shows its name too, which says both where
 *   the person is and where else they can go;
 * - another tab unfolds its name while the pointer rests on it or the keyboard reaches it, as
 *   the tab on screen shows it, unless the person asks for less motion;
 * - the line takes the room of its tabs, and the tab on screen the room of its name, no more;
 * - a name never wraps: it shortens before a tab leaves the line, at the panel's narrowest;
 * - every tab shows its name only in a panel wide enough for eight names in every language
 *   (64rem), where the line spans the panel and each tab takes the room of its own name.
 * It reads the panel's width with a container query, with no script. A folded name stays in the
 * page, so each tab keeps its name for screen readers.
 */
export function SettingsTabsNav({ tabs }: SettingsTabsNavProps) {
  return (
    <div className="@container">
      <TabsList className="max-w-full @5xl:w-full">
        {tabs.map((tab) => {
          const Icon = TAB_ICONS[tab.value]
          return (
            <TabsTrigger
              key={tab.value}
              value={tab.value}
              className="group/tab flex-none gap-0 px-1 hover:px-2 focus-visible:px-2 data-active:min-w-0 data-active:flex-initial data-active:px-2 motion-reduce:transition-none @5xl:min-w-0 @5xl:flex-auto @5xl:px-2 @5xl:data-active:flex-auto"
            >
              <Icon aria-hidden />
              {/* Folded to no width, the name unfolds beside the picture. */}
              <span className="ml-0 max-w-0 overflow-hidden whitespace-nowrap transition-all duration-200 group-hover/tab:ml-1.5 group-hover/tab:max-w-40 group-focus-visible/tab:ml-1.5 group-focus-visible/tab:max-w-40 group-data-active/tab:ml-1.5 group-data-active/tab:max-w-40 group-data-active/tab:text-ellipsis motion-reduce:transition-none @5xl:ml-1.5 @5xl:max-w-none @5xl:text-ellipsis">
                {tab.label}
              </span>
            </TabsTrigger>
          )
        })}
      </TabsList>
    </div>
  )
}
