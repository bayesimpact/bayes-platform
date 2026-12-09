import {
  EvalConversationRunSeriesRoutes,
  EvalExtractionRunSeriesRoutes,
} from "@bayes-platform/eval-contracts"
import type { EvalWorld } from "../factories/eval-world.factory"
import {
  buildConversationRunSeries,
  buildConversationRunSeriesRecord,
  buildConversationRunSeriesStability,
  buildExtractionRunSeries,
  buildExtractionRunSeriesRecord,
  buildExtractionRunSeriesStability,
} from "../factories/run-series.factory"
import { apiError, mockRoute } from "./mock-route"

/** The runs of a series that has just been created: they wait, in position order. */
const pendingRunsOf = (repetitions: number) =>
  Array.from({ length: repetitions }, (_unused, index) => ({
    id: crypto.randomUUID(),
    position: index + 1,
    status: "pending" as const,
    summary: null,
  }))

/** The conversation run series of a project: read, started, cancelled, renamed and deleted. */
export function conversationRunSeriesHandlers(world: EvalWorld) {
  const find = (projectId: string, seriesId: string) =>
    world.conversationRunSeries.find(
      (entry) => entry.projectId === projectId && entry.series.id === seriesId,
    )
  return [
    mockRoute(EvalConversationRunSeriesRoutes.getAll, ({ params }) =>
      world.conversationRunSeries
        .filter((entry) => entry.projectId === params.projectId)
        .map((entry) => entry.series),
    ),
    mockRoute(
      EvalConversationRunSeriesRoutes.getOne,
      ({ params }) =>
        find(params.projectId, params.evaluationConversationRunSeriesId)?.series ?? apiError(404),
    ),
    mockRoute(EvalConversationRunSeriesRoutes.createOne, ({ params, payload }) => {
      const created = buildConversationRunSeries({
        evaluationConversationDatasetId: payload.datasetId,
        agentId: payload.agentId,
        repetitions: payload.repetitions,
        recordLimit: payload.recordLimit,
        judgeModel: payload.judgeModel,
        judgeInstructions: payload.judgeInstructions,
        // As the API: a blank description is none.
        description: payload.description || null,
        status: "running",
        runs: pendingRunsOf(payload.repetitions),
        createdAt: Date.now(),
        updatedAt: Date.now(),
      })
      world.conversationRunSeries.unshift({ projectId: params.projectId, series: created })
      return created
    }),
    mockRoute(EvalConversationRunSeriesRoutes.getStability, ({ params, query }) => {
      const entry = find(params.projectId, params.evaluationConversationRunSeriesId)
      if (!entry) return apiError(404)
      const completedRuns = entry.series.runs.filter((run) => run.status === "completed").length
      return buildConversationRunSeriesStability({
        completedRuns,
        totalRuns: entry.series.runs.length,
        page: query.page,
        limit: query.limit,
      })
    }),
    mockRoute(EvalConversationRunSeriesRoutes.getRecord, ({ params, query }) =>
      find(params.projectId, params.evaluationConversationRunSeriesId)
        ? buildConversationRunSeriesRecord(query.key)
        : apiError(404),
    ),
    mockRoute(EvalConversationRunSeriesRoutes.cancelOne, ({ params }) => {
      const entry = find(params.projectId, params.evaluationConversationRunSeriesId)
      if (!entry) return apiError(404)
      entry.series.status = "cancelled"
      entry.series.updatedAt = Date.now()
      return entry.series
    }),
    mockRoute(EvalConversationRunSeriesRoutes.updateOne, ({ params, payload }) => {
      const entry = find(params.projectId, params.evaluationConversationRunSeriesId)
      if (!entry) return apiError(404)
      entry.series.description = payload.description || null
      return entry.series
    }),
    mockRoute(EvalConversationRunSeriesRoutes.deleteOne, ({ params }) => {
      const index = world.conversationRunSeries.findIndex(
        (entry) =>
          entry.projectId === params.projectId &&
          entry.series.id === params.evaluationConversationRunSeriesId,
      )
      if (index === -1) return apiError(404)
      world.conversationRunSeries.splice(index, 1)
      return { success: true }
    }),
  ]
}

/** The extraction run series of a project: read, started, cancelled, renamed and deleted. */
export function extractionRunSeriesHandlers(world: EvalWorld) {
  const find = (projectId: string, seriesId: string) =>
    world.extractionRunSeries.find(
      (entry) => entry.projectId === projectId && entry.series.id === seriesId,
    )
  return [
    mockRoute(EvalExtractionRunSeriesRoutes.getAll, ({ params }) =>
      world.extractionRunSeries
        .filter((entry) => entry.projectId === params.projectId)
        .map((entry) => entry.series),
    ),
    mockRoute(
      EvalExtractionRunSeriesRoutes.getOne,
      ({ params }) =>
        find(params.projectId, params.evaluationExtractionRunSeriesId)?.series ?? apiError(404),
    ),
    mockRoute(EvalExtractionRunSeriesRoutes.createOne, ({ params, payload }) => {
      const created = buildExtractionRunSeries({
        evaluationExtractionDatasetId: payload.evaluationExtractionDatasetId,
        agentId: payload.agentId,
        keyMapping: payload.keyMapping,
        repetitions: payload.repetitions,
        recordLimit: payload.recordLimit,
        status: "running",
        runs: pendingRunsOf(payload.repetitions),
        createdAt: Date.now(),
        updatedAt: Date.now(),
      })
      world.extractionRunSeries.unshift({ projectId: params.projectId, series: created })
      return created
    }),
    mockRoute(EvalExtractionRunSeriesRoutes.getStability, ({ params, query }) => {
      const entry = find(params.projectId, params.evaluationExtractionRunSeriesId)
      if (!entry) return apiError(404)
      const completedRuns = entry.series.runs.filter((run) => run.status === "completed").length
      return buildExtractionRunSeriesStability({
        completedRuns,
        totalRuns: entry.series.runs.length,
        page: query.page,
        limit: query.limit,
      })
    }),
    mockRoute(EvalExtractionRunSeriesRoutes.getRecord, ({ params, query }) =>
      find(params.projectId, params.evaluationExtractionRunSeriesId)
        ? buildExtractionRunSeriesRecord(query.key)
        : apiError(404),
    ),
    mockRoute(EvalExtractionRunSeriesRoutes.cancelOne, ({ params }) => {
      const entry = find(params.projectId, params.evaluationExtractionRunSeriesId)
      if (!entry) return apiError(404)
      entry.series.status = "cancelled"
      entry.series.updatedAt = Date.now()
      return entry.series
    }),
    mockRoute(EvalExtractionRunSeriesRoutes.updateOne, ({ params, payload }) => {
      const entry = find(params.projectId, params.evaluationExtractionRunSeriesId)
      if (!entry) return apiError(404)
      entry.series.description = payload.description || null
      return entry.series
    }),
    mockRoute(EvalExtractionRunSeriesRoutes.deleteOne, ({ params }) => {
      const index = world.extractionRunSeries.findIndex(
        (entry) =>
          entry.projectId === params.projectId &&
          entry.series.id === params.evaluationExtractionRunSeriesId,
      )
      if (index === -1) return apiError(404)
      world.extractionRunSeries.splice(index, 1)
      return { success: true }
    }),
  ]
}
