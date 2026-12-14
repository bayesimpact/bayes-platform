import { Tabs, TabsList, TabsTrigger } from "@bayes-platform/app-ui/components/tabs"
import { Plural, useLingui } from "@lingui/react/macro"
import type { ReactNode } from "react"
import { ROW_END, ROW_START } from "../command-center"
import type { CommandCenterTab } from "../hooks/use-command-center-tabs"

/**
 * The keys a tab keeps for itself, which the list of the command center acts on too: Enter
 * picks the tab, Home and End go to the first and the last one. The arrows up and down stay
 * the list's, from a tab too.
 */
const KEYS_OF_A_TAB = ["Enter", "Home", "End"]

/**
 * An end of the row: as far from the top as a tab, which sits inside the padding of its list, so
 * the two ends stand on the line of the first tabs. Each is marked, so the Tab key finds the
 * control it holds (`command-center-row.ts`).
 */
const END_CLASSES = "mt-0.75 min-w-0 shrink-0"

export type CommandCenterProjectTabsProps = {
  /**
   * The tabs, in order: the person's projects, as the command center names them, each with how
   * many agents it holds, after the tab of the agents opened last, which shows no number.
   */
  tabs: CommandCenterTab[]
  /** The tab whose agents the list shows: none while a search looks everywhere. */
  shownTab: string | undefined
  onShow: (tab: string) => void
  /** What the row starts with, such as the choice of the organization the tabs are of. */
  start?: ReactNode
  /** What the row ends with, such as the button that creates a project. */
  end?: ReactNode
}

/**
 * The tabs of the command center, under its search: one per project, so the list holds the
 * agents of one project at a time. Many projects go on as many lines as they need; on a
 * phone, where lines would take the screen, the row scrolls sideways. The row may start
 * with what the tabs depend on, and end with what adds one. With no tab, for a person with
 * one project, the row holds its two ends alone.
 */
export function CommandCenterProjectTabs({
  tabs,
  shownTab,
  onShow,
  start,
  end,
}: CommandCenterProjectTabsProps) {
  const { t, i18n } = useLingui()
  const numberFormat = new Intl.NumberFormat(i18n.locale)
  return (
    <div className="flex shrink-0 items-start gap-2 border-b px-3 py-1">
      {start ? (
        <div className={END_CLASSES} data-row-end={ROW_START}>
          {start}
        </div>
      ) : null}
      <Tabs
        value={shownTab ?? null}
        onValueChange={(tab) => {
          if (typeof tab === "string") onShow(tab)
        }}
        className="no-scrollbar min-w-0 flex-1 overflow-x-auto"
      >
        {tabs.length === 0 ? null : (
          <TabsList
            variant="line"
            className="justify-start gap-x-1 gap-y-2 group-data-horizontal/tabs:h-auto sm:w-full sm:flex-wrap"
            aria-label={t({
              message: "Workspaces",
              comment: "The tabs of the list that switches agent, one per workspace",
            })}
            // The list around the tabs would take Enter for its own line, and open an agent.
            // Escape still closes the dialog.
            onKeyDown={(event) => {
              if (KEYS_OF_A_TAB.includes(event.key)) event.stopPropagation()
            }}
          >
            {tabs.map((tab) => {
              const agentCount = tab.agentCount
              return (
                // A height of its own: the tab's own follows its list, which holds several lines here.
                <TabsTrigger key={tab.id} value={tab.id} className="h-7 flex-none gap-1.5 px-2">
                  {tab.name}
                  {agentCount === undefined ? null : (
                    <>
                      <span aria-hidden className="text-xs text-muted-foreground tabular-nums">
                        {numberFormat.format(agentCount)}
                      </span>
                      <span className="sr-only">
                        <Plural
                          value={agentCount}
                          one="# agent"
                          other="# agents"
                          comment="How many agents a workspace holds, on its tab in the list that switches agent"
                        />
                      </span>
                    </>
                  )}
                </TabsTrigger>
              )
            })}
          </TabsList>
        )}
      </Tabs>
      {end ? (
        <div className={END_CLASSES} data-row-end={ROW_END}>
          {end}
        </div>
      ) : null}
    </div>
  )
}
