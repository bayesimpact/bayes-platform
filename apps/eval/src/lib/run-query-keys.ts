import type { ProjectParamsDto } from "@bayes-platform/eval-contracts"
import type { QueryClient } from "@tanstack/react-query"

/**
 * The roots of the query keys of the runs, for each type of agent. The runs' features build their
 * keys on them, and the datasets' features invalidate them: the API deletes a dataset's runs with
 * the dataset.
 */
export const CONVERSATION_RUNS_QUERY_KEY = ["conversation-runs"] as const
export const EXTRACTION_RUNS_QUERY_KEY = ["extraction-runs"] as const
/** The same for the run series: the API deletes a dataset's series with the dataset too. */
export const CONVERSATION_RUN_SERIES_QUERY_KEY = ["conversation-run-series"] as const
export const EXTRACTION_RUN_SERIES_QUERY_KEY = ["extraction-run-series"] as const

/**
 * The roots of the queries of one run: its detail and its records. A series deleted removes its
 * runs' queries with them.
 */
export const conversationRunQueryKeyOf = (runId: string) =>
  [...CONVERSATION_RUNS_QUERY_KEY, "run", runId] as const
export const extractionRunQueryKeyOf = (runId: string) =>
  [...EXTRACTION_RUNS_QUERY_KEY, "run", runId] as const

/**
 * The project's saved instructions for the judge: a run, or a series, started from changed ones
 * saves them as new ones.
 */
export const judgeInstructionsQueryKeyOf = (project: ProjectParamsDto) =>
  [...CONVERSATION_RUNS_QUERY_KEY, "judge-instructions", project.projectId] as const

/** The id of a cached value that is a conversation run of the subset, or none. */
function runIdOfSubset(value: unknown, subsetId: string): string | null {
  if (typeof value !== "object" || value === null) return null
  if (!("id" in value) || typeof value.id !== "string") return null
  if (!("evaluationConversationDatasetSubsetId" in value)) return null
  return value.evaluationConversationDatasetSubsetId === subsetId ? value.id : null
}

/**
 * Removes the cached queries of the conversation runs that asked a subset, once the API deleted
 * them with it: a step back in the browser must not show one again. The cache knows them from a
 * run's page or from the list of the project's runs.
 */
export function removeConversationRunsOfSubset(queryClient: QueryClient, subsetId: string) {
  const runIds = new Set<string>()
  for (const [, data] of queryClient.getQueriesData({ queryKey: CONVERSATION_RUNS_QUERY_KEY })) {
    for (const value of Array.isArray(data) ? data : [data]) {
      const runId = runIdOfSubset(value, subsetId)
      if (runId !== null) runIds.add(runId)
    }
  }
  for (const runId of runIds) {
    queryClient.removeQueries({ queryKey: conversationRunQueryKeyOf(runId) })
  }
}

/** The key of the runs list of a project: what a series start, cancel or deletion reads again. */
export const conversationRunsOfProjectKey = (project: ProjectParamsDto) =>
  [...CONVERSATION_RUNS_QUERY_KEY, "project", project.organizationId, project.projectId] as const
export const extractionRunsOfProjectKey = (project: ProjectParamsDto) =>
  [...EXTRACTION_RUNS_QUERY_KEY, "project", project.organizationId, project.projectId] as const

export const conversationRunSeriesOfProjectKey = (project: ProjectParamsDto) =>
  [
    ...CONVERSATION_RUN_SERIES_QUERY_KEY,
    "project",
    project.organizationId,
    project.projectId,
  ] as const

export const extractionRunSeriesOfProjectKey = (project: ProjectParamsDto) =>
  [
    ...EXTRACTION_RUN_SERIES_QUERY_KEY,
    "project",
    project.organizationId,
    project.projectId,
  ] as const
