import { createFileRoute, notFound } from "@tanstack/react-router"
import { PageSkeleton } from "@/components/shared/PageSkeleton"
import { RouteErrorState } from "@/components/shared/RouteErrorState"
import { useMe } from "@/features/account"
import { agentMembersSearchSchema, loadAgentMembers, MembersPage } from "@/features/agent-members"
import { agentMemberAccessOf, useCurrentAgent } from "@/features/agents"

/**
 * The members of an agent, at the path of the Studio of apps/web. The people who may read them
 * on this agent open it: for anyone else, the page is not found.
 */
export const Route = createFileRoute(
  "/_authenticated/o/$organizationId/p/$projectId/a/$agentId/members",
)({
  validateSearch: agentMembersSearchSchema,
  loader: async ({ context, params }) => {
    const access = agentMemberAccessOf(context.agent)
    if (!access.canRead) throw notFound()
    await loadAgentMembers(context.queryClient, params, access)
  },
  pendingComponent: PageSkeleton,
  errorComponent: RouteErrorState,
  component: MembersRoute,
})

function MembersRoute() {
  const { agent: foundAgent, historyAgent } = Route.useRouteContext()
  const agent = useCurrentAgent(foundAgent)
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const { user } = useMe()
  const access = agentMemberAccessOf(agent)
  return (
    <MembersPage
      agent={historyAgent}
      agentName={agent.name}
      agentType={agent.type}
      currentUserId={user.id}
      canInvite={access.canInvite}
      canUpdateRoles={access.canUpdateRoles}
      canRemoveMembers={access.canRemove}
      search={search}
      onSearchChange={(changes) =>
        void navigate({ search: (previous) => ({ ...previous, ...changes }), replace: true })
      }
    />
  )
}
