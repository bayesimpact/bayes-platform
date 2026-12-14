import { loaderStaleTime } from "@bayes-platform/frontend-lib"
import type { ProjectParamsDto, SessionCategoryOutputDto } from "@bayes-platform/studio-contracts"
import type { QueryClient } from "@tanstack/react-query"
import { sessionCategoriesQueryOptions } from "./api/queries"

/** Loads, for a route's loader, the categories the conversations of a project's agents are sorted in. */
export function loadSessionCategories(
  queryClient: QueryClient,
  project: ProjectParamsDto,
): Promise<SessionCategoryOutputDto[]> {
  return queryClient.query({
    ...sessionCategoriesQueryOptions(project),
    staleTime: loaderStaleTime,
  })
}
