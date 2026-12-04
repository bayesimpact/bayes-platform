import { useSuspenseQuery } from "@tanstack/react-query"
import { studioWorkspaceQueryOptions } from "../api/queries"
import type { StudioWorkspace } from "../studio-agents"

/** What the app holds for the person, from the query `loadStudioWorkspace` started. */
export function useStudioWorkspace(): StudioWorkspace {
  return useSuspenseQuery(studioWorkspaceQueryOptions()).data
}
