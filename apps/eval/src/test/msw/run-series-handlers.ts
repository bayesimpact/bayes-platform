import {
  EvalConversationRunSeriesRoutes,
  EvalExtractionRunSeriesRoutes,
  type RunSeriesFiguresDto,
} from "@bayes-platform/eval-contracts"
import { buildConversationRun } from "../factories/conversation-runs.factory"
import type { EvalWorld } from "../factories/eval-world.factory"
import { buildExtractionRun } from "../factories/extraction-runs.factory"
import {
  buildConversationRunSeries,
  buildConversationRunSeriesRecord,
  buildConversationRunSeriesStability,
  buildExtractionRunSeries,
  buildExtractionRunSeriesRecord,
  buildExtractionRunSeriesStability,
} from "../factories/run-series.factory"
import { apiError, mockRoute } from "./mock-route"

/** What the stability of a series answers from its entry: its runs, and a page of its rows. */
export function stabilityOf<TRow extends { isStable: boolean | null }>(
  entry: {
    series: { runs: { status: string }[] }
    rows?: TRow[]
    figures?: RunSeriesFiguresDto
  },
  { page, limit }: { page: number; limit: number },
) {
  const rows = entry.rows ?? []
  const completedRuns = entry.series.runs.filter((run) => run.status === "completed").length
  return {
    completedRuns,
    totalRuns: entry.series.runs.length,
    ...(entry.figures ? { figures: entry.figures } : {}),
    // As the API: below 2 completed runs, no record is stable or unstable.
    stableRecords: completedRuns < 2 ? null : rows.filter((row) => row.isStable === true).length,
    totalRecords: rows.length,
    rows: rows.slice(page * limit, (page + 1) * limit),
    total: rows.length,
    page,
    limit,
  }
}

/** The runs of a series that has just been created: they wait, in position order. */
const pendingRunsOf = (repetitions: number) =>
  Array.from({ length: repetitions }, (_unused, index) => ({
    id: crypto.randomUUID(),
    position: index + 1,
    status: "pending" as const,
    summary: null,
  }))

/** The conversation run series of a project: read, started, cancelled and deleted. */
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
        subsetId: payload.subsetId ?? null,
        agentId: payload.agentId,
        repetitions: payload.repetitions,
        judgeModel: payload.judgeModel,
        // As the API: a blank description is none.
        description: payload.description || null,
        status: "running",
        runs: pendingRunsOf(payload.repetitions),
        createdAt: Date.now(),
      })
      world.conversationRunSeries.unshift({ projectId: params.projectId, series: created })
      // As the API: each run of the series is a run of the project too, which waits.
      for (const run of created.runs) {
        world.conversationRuns.unshift(
          buildConversationRun(params.projectId, {
            id: run.id,
            agentId: payload.agentId,
            evaluationConversationDatasetId: payload.datasetId,
            evaluationConversationDatasetSubsetId: payload.subsetId ?? null,
            status: "pending",
            judgeModel: payload.judgeModel,
            judgeInstructions: payload.judgeInstructions,
            description: payload.description || null,
            seriesId: created.id,
            seriesPosition: run.position,
            summary: null,
            createdAt: created.createdAt,
            updatedAt: created.createdAt,
          }),
        )
      }
      return created
    }),
    mockRoute(EvalConversationRunSeriesRoutes.getStability, ({ params, query }) => {
      const entry = find(params.projectId, params.evaluationConversationRunSeriesId)
      if (!entry) return apiError(404)
      return buildConversationRunSeriesStability(stabilityOf(entry, query))
    }),
    mockRoute(EvalConversationRunSeriesRoutes.getRecord, ({ params, query }) => {
      const entry = find(params.projectId, params.evaluationConversationRunSeriesId)
      if (!entry) return apiError(404)
      return (
        entry.records?.find((record) => record.key === query.key) ??
        buildConversationRunSeriesRecord(query.key)
      )
    }),
    mockRoute(EvalConversationRunSeriesRoutes.cancelOne, ({ params }) => {
      const entry = find(params.projectId, params.evaluationConversationRunSeriesId)
      if (!entry) return apiError(404)
      entry.series.status = "cancelled"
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

/** The extraction run series of a project: read, started, cancelled and deleted. */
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
        status: "running",
        runs: pendingRunsOf(payload.repetitions),
        createdAt: Date.now(),
      })
      world.extractionRunSeries.unshift({ projectId: params.projectId, series: created })
      // As the API: each run of the series is a run of the project too, which waits.
      for (const run of created.runs) {
        world.extractionRuns.unshift(
          buildExtractionRun(params.projectId, {
            id: run.id,
            agentId: payload.agentId,
            evaluationExtractionDatasetId: payload.evaluationExtractionDatasetId,
            keyMapping: payload.keyMapping,
            status: "pending",
            seriesId: created.id,
            seriesPosition: run.position,
            summary: null,
            createdAt: created.createdAt,
            updatedAt: created.createdAt,
          }),
        )
      }
      return created
    }),
    mockRoute(EvalExtractionRunSeriesRoutes.getStability, ({ params, query }) => {
      const entry = find(params.projectId, params.evaluationExtractionRunSeriesId)
      if (!entry) return apiError(404)
      return buildExtractionRunSeriesStability(stabilityOf(entry, query))
    }),
    mockRoute(EvalExtractionRunSeriesRoutes.getRecord, ({ params, query }) => {
      const entry = find(params.projectId, params.evaluationExtractionRunSeriesId)
      if (!entry) return apiError(404)
      return (
        entry.records?.find((record) => record.key === query.key) ??
        buildExtractionRunSeriesRecord(query.key)
      )
    }),
    mockRoute(EvalExtractionRunSeriesRoutes.cancelOne, ({ params }) => {
      const entry = find(params.projectId, params.evaluationExtractionRunSeriesId)
      if (!entry) return apiError(404)
      entry.series.status = "cancelled"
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
