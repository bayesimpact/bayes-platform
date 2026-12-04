import { TabsList, TabsTrigger } from "@bayes-platform/app-ui/components/tabs"
import { Tooltip, TooltipContent, TooltipTrigger } from "@bayes-platform/app-ui/components/tooltip"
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
 *   the person is and where else they can go; a tooltip names each of the others;
 * - the line takes the room of its tabs, and the tab on screen the room of its name, no more;
 * - a name never wraps: it shortens before a tab leaves the line, at the panel's narrowest;
 * - every tab shows its name only in a panel wide enough for eight names in every language
 *   (64rem), where the line spans the panel and each tab takes the room of its own name.
 * It reads the panel's width with a container query, with no script.
 */
export function SettingsTabsNav({ tabs }: SettingsTabsNavProps) {
  return (
    <div className="@container">
      <TabsList className="max-w-full @5xl:w-full">
        {tabs.map((tab) => {
          const Icon = TAB_ICONS[tab.value]
          return (
            // The name of each section shows when the pointer rests on its tab, or the keyboard
            // reaches it: a tab shown as its picture alone needs it.
            <Tooltip key={tab.value}>
              <TooltipTrigger
                render={
                  <TabsTrigger
                    value={tab.value}
                    className="group/tab flex-none px-1 data-active:min-w-0 data-active:flex-initial data-active:px-2 @5xl:min-w-0 @5xl:flex-auto @5xl:px-2 @5xl:data-active:flex-auto"
                  />
                }
              >
                <Icon aria-hidden />
                <span className="sr-only group-data-active/tab:not-sr-only group-data-active/tab:truncate @5xl:not-sr-only @5xl:truncate">
                  {tab.label}
                </span>
              </TooltipTrigger>
              <TooltipContent>{tab.label}</TooltipContent>
            </Tooltip>
          )
        })}
      </TabsList>
    </div>
  )
}
