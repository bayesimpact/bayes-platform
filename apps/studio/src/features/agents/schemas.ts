import { z } from "zod"

/**
 * The search params of an agent's pages. `switchAgent` opens the command
 * center that switches agent, as the app's home does for a person with several agents, so they
 * land on one and can go elsewhere at once. `settings` opens the panel of the agent's settings,
 * as the page of an agent just created or copied does: its settings are what comes next.
 */
export const agentSearchSchema = z.object({
  switchAgent: z.boolean().optional().catch(undefined),
  settings: z.boolean().optional().catch(undefined),
})
