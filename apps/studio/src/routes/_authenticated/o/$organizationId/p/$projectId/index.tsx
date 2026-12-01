import { createFileRoute, notFound, redirect } from "@tanstack/react-router"
import { AppLogo } from "@/components/shared/AppLogo"
import { AppShell } from "@/components/shared/AppShell"
import { AppShellSkeleton } from "@/components/shared/AppShellSkeleton"
import { RouteErrorState } from "@/components/shared/RouteErrorState"
import {
  agentPathParams,
  findProjectDefaultAgent,
  findStudioProject,
  flattenStudioAgents,
  loadStudioWorkspace,
  NoAgentState,
  readLastAgentId,
} from "@/features/agents"
import { AppSidebarFooter } from "@/routes/-components/AppSidebarFooter"

/**
 * A project has no page of its own while it has an agent: its URL, where the other apps' menus
 * lead, opens the project's default agent. As on the app's home, a person with several agents
 * gets the command center over it, so they can go elsewhere at once. A project with no agent
 * yet says so, and a person who may create agents there creates its first one, as on the
 * project's page of the Studio of apps/web. A project the app does not open for the person is
 * not found.
 */
export const Route = createFileRoute("/_authenticated/o/$organizationId/p/$projectId/")({
  loader: async ({ context, params }) => {
    const { projects, groups } = await loadStudioWorkspace(context.queryClient)
    const agent = findProjectDefaultAgent(groups, params, readLastAgentId())
    if (agent) {
      throw redirect({
        to: "/o/$organizationId/p/$projectId/a/$agentId",
        params: agentPathParams(agent),
        search: flattenStudioAgents(groups).length > 1 ? { switchAgent: true } : {},
        replace: true,
      })
    }
    const project = findStudioProject(projects, params)
    if (!project) throw notFound()
    return project
  },
  pendingComponent: AppShellSkeleton,
  errorComponent: RouteErrorState,
  component: EmptyProjectRoute,
})

function EmptyProjectRoute() {
  const project = Route.useLoaderData()
  return (
    <AppShell header={<AppLogo />} footer={<AppSidebarFooter />}>
      <NoAgentState project={project} />
    </AppShell>
  )
}
