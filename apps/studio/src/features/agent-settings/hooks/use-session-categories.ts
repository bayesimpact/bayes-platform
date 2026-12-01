import type { ProjectParamsDto } from "@bayes-platform/studio-contracts"
import { useQuery } from "@tanstack/react-query"
import { sessionCategoriesQueryOptions } from "../api/queries"

/**
 * The categories the conversations of a project's agents are sorted in: empty until they are
 * known, and for a project that has none.
 */
export function useSessionCategories(project: ProjectParamsDto): { id: string; name: string }[] {
  // useQuery: optional data, shown once known, which holds no page back.
  const { data } = useQuery(sessionCategoriesQueryOptions(project))
  return data ?? []
}
