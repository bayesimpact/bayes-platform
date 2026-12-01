import { Tabs, TabsList, TabsTrigger } from "@bayes-platform/app-ui/components/tabs"
import { useLingui } from "@lingui/react/macro"

/** The keys the list of the command center acts on, which a tab keeps for itself. */
const KEYS_OF_THE_LIST = ["Enter", "ArrowUp", "ArrowDown", "Home", "End"]

export type CommandCenterProjectTabsProps = {
  /**
   * The tabs, in order: the person's projects, as the command center names them, each with how
   * many agents it holds, after the tab of the agents opened last, which shows no number.
   */
  tabs: { id: string; name: string; agentCount?: number }[]
  /** The tab whose agents the list shows: none while a search looks everywhere. */
  shownTab: string | undefined
  onShow: (tab: string) => void
}

/**
 * The tabs of the command center, under its search: one per project, so the list holds the
 * agents of one project at a time. Many projects go on as many lines as they need; on a
 * phone, where lines would take the screen, the row scrolls sideways.
 */
export function CommandCenterProjectTabs({
  tabs,
  shownTab,
  onShow,
}: CommandCenterProjectTabsProps) {
  const { t } = useLingui()
  return (
    <Tabs
      value={shownTab ?? null}
      onValueChange={(tab) => {
        if (typeof tab === "string") onShow(tab)
      }}
      className="no-scrollbar shrink-0 overflow-x-auto border-b px-3 py-1"
    >
      <TabsList
        variant="line"
        className="justify-start gap-x-1 gap-y-2 group-data-horizontal/tabs:h-auto sm:w-full sm:flex-wrap"
        aria-label={t`Workspaces`}
        // The keys that move in the tabs and pick one are theirs: the list around them would
        // take Enter for its own line, and open an agent. Escape still closes the dialog.
        onKeyDown={(event) => {
          if (KEYS_OF_THE_LIST.includes(event.key)) event.stopPropagation()
        }}
      >
        {tabs.map((tab) => (
          // A height of its own: the tab's own follows its list, which holds several lines here.
          <TabsTrigger key={tab.id} value={tab.id} className="h-7 flex-none gap-1.5 px-2">
            {tab.name}
            {tab.agentCount === undefined ? null : (
              <span className="text-xs text-muted-foreground tabular-nums">{tab.agentCount}</span>
            )}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  )
}
