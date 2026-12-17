import type { InvitationOutputDto } from "@bayes-platform/eval-contracts"
import { loaderStaleTime } from "@bayes-platform/frontend-lib"
import type { QueryClient } from "@tanstack/react-query"
import { myInvitationsQueryOptions } from "./api/queries"

/** Loads, for a route's loader, the pending invitations `NoEvaluationAccessPage` lists. */
export function loadMyInvitations(queryClient: QueryClient): Promise<InvitationOutputDto[]> {
  return queryClient.query({ ...myInvitationsQueryOptions(), staleTime: loaderStaleTime })
}
