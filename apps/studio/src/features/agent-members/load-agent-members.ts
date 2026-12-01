import { loaderStaleTime } from "@bayes-platform/frontend-lib"
import type { AgentParamsDto } from "@bayes-platform/studio-contracts"
import type { QueryClient } from "@tanstack/react-query"
import { orNotFound } from "@/lib/not-found"
import {
  agentInvitationsQueryOptions,
  agentMembersQueryOptions,
  assignableAgentRolesQueryOptions,
} from "./api/queries"

/**
 * Loads the members of an agent and the roles they can be given, with its pending invitations
 * for a person who may invite. A person who may not read them finds no page.
 */
export function loadAgentMembers(
  queryClient: QueryClient,
  agent: AgentParamsDto,
  access: { canInvite: boolean },
) {
  return orNotFound(() =>
    Promise.all([
      queryClient.query({ ...agentMembersQueryOptions(agent), staleTime: loaderStaleTime }),
      queryClient.query({
        ...assignableAgentRolesQueryOptions(agent),
        staleTime: loaderStaleTime,
      }),
      access.canInvite
        ? queryClient.query({
            ...agentInvitationsQueryOptions(agent),
            staleTime: loaderStaleTime,
          })
        : null,
    ]),
  )
}
