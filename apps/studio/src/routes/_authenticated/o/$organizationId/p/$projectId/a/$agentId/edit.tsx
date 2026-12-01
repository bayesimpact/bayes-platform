import { createFileRoute, redirect } from "@tanstack/react-router"
import { tabOfOldEditorLink } from "@/features/agent-settings"

/**
 * The URL of the agent's editor in the Studio of apps/web, which was a page of its own. The
 * settings are a panel beside the agent's page here: an old link opens that page with the panel
 * on the tab its `?tab=` asked for, under the name the tab has here.
 */
export const Route = createFileRoute(
  "/_authenticated/o/$organizationId/p/$projectId/a/$agentId/edit",
)({
  beforeLoad: ({ params, search }) => {
    throw redirect({
      to: "/o/$organizationId/p/$projectId/a/$agentId",
      params,
      search: { settings: true, tab: tabOfOldEditorLink(search.tab) },
      replace: true,
    })
  },
})
