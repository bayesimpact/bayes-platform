import { defineRoute } from "./helpers"

const agent = defineRoute("/playground/o/:organizationId/p/:projectId/a/:agentId")

/**
 * Pages of the playground (apps/studio), the Studio rebuilt as an app of its own, served at
 * `/playground`: a link to one leaves this app with a full page load, never through its router.
 */
export const PlaygroundRoutes = {
  agent,
  agentEdit: agent.extend("/edit"),
}
