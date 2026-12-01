import { type ProjectParamsDto, StudioTestCasesRoutes } from "@bayes-platform/studio-contracts"
import { queryOptions } from "@tanstack/react-query"
import { apiRequest } from "@/lib/api-client"
import { testCaseKeys } from "./keys"

/** The conversation datasets of a project, which a reply saved as a test case can join. */
export const testCaseDatasetsQueryOptions = (project: ProjectParamsDto) =>
  queryOptions({
    queryKey: testCaseKeys.datasets(project.projectId),
    queryFn: ({ signal }) =>
      apiRequest(StudioTestCasesRoutes.getDatasets, { params: project, signal }),
  })
