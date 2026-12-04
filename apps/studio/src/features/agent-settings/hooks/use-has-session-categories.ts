import type { AgentTypeDto, ProjectParamsDto } from "@bayes-platform/studio-contracts"
import { useQuery } from "@tanstack/react-query"
import { sessionCategoriesQueryOptions } from "../api/queries"

/**
 * Whether a conversation agent's workspace has categories to sort its conversations in, which
 * opens the sheet of the agent's categories. False while the list is read, or when it fails.
 */
export function useHasSessionCategories(project: ProjectParamsDto, agentType: AgentTypeDto) {
  // useQuery: optional data, a link of the sidebar that shows once the list holds something,
  // beside a page that does not wait for it.
  const categories = useQuery({
    ...sessionCategoriesQueryOptions(project),
    enabled: agentType === "conversation",
  })
  return agentType === "conversation" && (categories.data?.length ?? 0) > 0
}
