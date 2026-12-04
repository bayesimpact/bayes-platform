import { loaderStaleTime } from "@bayes-platform/frontend-lib"
import type { QueryClient } from "@tanstack/react-query"
import { studioWorkspaceQueryOptions } from "./api/queries"
import type { StudioWorkspace } from "./studio-agents"

/** Loads, for a route's `beforeLoad` or loader, what the app holds for the person, which stays cached. */
export function loadStudioWorkspace(queryClient: QueryClient): Promise<StudioWorkspace> {
  return queryClient.query({ ...studioWorkspaceQueryOptions(), staleTime: loaderStaleTime })
}

/** Loads what the person holds again, after they joined a project or an agent. */
export function refreshStudioWorkspace(queryClient: QueryClient): Promise<void> {
  return queryClient.invalidateQueries({ queryKey: studioWorkspaceQueryOptions().queryKey })
}
