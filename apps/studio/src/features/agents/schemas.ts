import { z } from "zod"

/**
 * The search params of an agent's pages. `switchAgent` opens the command
 * center that switches agent, as the app's home does for a person with several agents, so they
 * land on one and can go elsewhere at once. `settings` opens the panel of the agent's settings,
 * as the page of an agent just created or copied does: its settings are what comes next. `tab`
 * names the tab that panel shows: the panel checks it against the tabs of the agent, and shows
 * its first one for a name it does not have.
 */
export const agentSearchSchema = z.object({
  switchAgent: z.boolean().optional().catch(undefined),
  settings: z.boolean().optional().catch(undefined),
  tab: z.string().optional().catch(undefined),
  /** Whether the sheet of how the agent is embedded shows over the page. */
  embed: z.boolean().optional().catch(undefined),
  /** Whether the sheet of the categories the agent sorts its conversations in shows over the page. */
  categories: z.boolean().optional().catch(undefined),
  /** Whether the sheet that renames the agent shows over the page. */
  rename: z.boolean().optional().catch(undefined),
})

type AgentSearch = z.output<typeof agentSearchSchema>

/**
 * Keeps the tab of the settings in the URL from one page of an agent to the next, for the
 * `search.middlewares` of the agent's route. A link that names a tab, or that drops it, wins;
 * a link that opens the settings (`settings`) chooses its own tab, or the first one.
 */
export function keepSettingsTab<TSearch extends AgentSearch>({
  search,
  next,
}: {
  search: TSearch
  next: (search: TSearch) => TSearch
}): TSearch {
  const asked = next(search)
  if ("tab" in asked || asked.settings === true || search.tab === undefined) return asked
  return { ...asked, tab: search.tab }
}
