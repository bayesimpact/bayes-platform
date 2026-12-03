import type { ProjectParamsDto, SessionCategoryOutputDto } from "@bayes-platform/studio-contracts"
import { useSuspenseQuery } from "@tanstack/react-query"
import { sessionCategoriesQueryOptions } from "../api/queries"

/**
 * The categories the conversations of a project's agents are sorted in, from the query
 * `loadSessionCategories` started: empty for a project that has none.
 */
export function useSessionCategories(project: ProjectParamsDto): SessionCategoryOutputDto[] {
  return useSuspenseQuery(sessionCategoriesQueryOptions(project)).data
}
