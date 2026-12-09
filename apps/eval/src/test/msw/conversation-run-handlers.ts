import {
  EvalAgentsRoutes,
  EvalConversationRunsRoutes,
  EvalJudgeInstructionsRoutes,
  type MeOutputDto,
} from "@bayes-platform/eval-contracts"
import {
  buildAgentModels,
  buildConversationRun,
  buildConversationRunRecord,
} from "../factories/conversation-runs.factory"
import type { EvalWorld } from "../factories/eval-world.factory"
import { buildJudgeInstruction } from "../factories/judge-instructions.factory"
import { apiError, mockRoute } from "./mock-route"

/**
 * The conversation runs of a project and what a new one picks from: versions, models and the
 * saved instructions for the judge.
 */
export function conversationRunHandlers(world: EvalWorld, me: MeOutputDto) {
  const find = (runId: string) => world.conversationRuns.find((entry) => entry.run.id === runId)
  const setStatus = (runId: string, status: "running" | "cancelled") => {
    const entry = find(runId)
    if (!entry) return apiError(404)
    entry.run.status = status
    entry.run.updatedAt = Date.now()
    return entry.run
  }
  /** Saves instructions for the judge, by the signed-in person, as the newest of the project. */
  const saveInstruction = (projectId: string, content: string) => {
    const saved = buildJudgeInstruction(projectId, {
      content,
      createdBy: { name: me.user.name },
      createdAt: Date.now(),
    })
    world.judgeInstructions.unshift(saved)
    return saved.instruction
  }
  /** The saved instructions a new run points at: those picked, or new ones when the text changed. */
  const instructionIdOf = (
    projectId: string,
    pickedId: string | null,
    content: string | null,
  ): string | null => {
    if (pickedId === null || content === null) return null
    const picked = world.judgeInstructions.find((entry) => entry.instruction.id === pickedId)
    if (picked?.instruction.content === content) return pickedId
    return saveInstruction(projectId, content).id
  }
  return [
    mockRoute(EvalAgentsRoutes.getModels, () => buildAgentModels()),
    mockRoute(EvalJudgeInstructionsRoutes.getAll, ({ params }) =>
      world.judgeInstructions
        .filter((entry) => entry.projectId === params.projectId)
        .map((entry) => entry.instruction)
        .sort((first, second) => second.createdAt - first.createdAt),
    ),
    mockRoute(EvalJudgeInstructionsRoutes.createOne, ({ params, payload }) => {
      const entry = find(payload.evaluationConversationRunId)
      if (!entry || entry.projectId !== params.projectId) return apiError(404)
      if (!entry.run.judgeInstructions || entry.run.judgeInstructionId) return apiError(422)
      const saved = saveInstruction(params.projectId, entry.run.judgeInstructions)
      entry.run.judgeInstructionId = saved.id
      return saved
    }),
    mockRoute(EvalConversationRunsRoutes.getAll, ({ params }) =>
      world.conversationRuns
        .filter((entry) => entry.projectId === params.projectId)
        .map((entry) => entry.run),
    ),
    mockRoute(
      EvalConversationRunsRoutes.getOne,
      ({ params }) => find(params.evaluationConversationRunId)?.run ?? apiError(404),
    ),
    mockRoute(EvalConversationRunsRoutes.getRecords, ({ params, query }) => {
      const entry = find(params.evaluationConversationRunId)
      if (!entry) return apiError(404)
      const start = query.page * query.limit
      return {
        records: entry.records.slice(start, start + query.limit),
        total: entry.records.length,
        page: query.page,
        limit: query.limit,
      }
    }),
    mockRoute(EvalConversationRunsRoutes.createOne, ({ params, payload }) => {
      const dataset = world.conversationDatasets.find(
        (entry) => entry.dataset.id === payload.datasetId,
      )
      const subsetId = payload.subsetId ?? null
      if (!dataset) return apiError(404)
      // As the API: a subset of another dataset is not found, and a run of one asks its records.
      if (subsetId !== null && !dataset.subsets.some((subset) => subset.id === subsetId)) {
        return apiError(404)
      }
      const askedRecords =
        subsetId === null
          ? dataset.records
          : dataset.records.filter((record) => record.subsetId === subsetId)
      // As the API: saved instructions of no run of this project are not found, and no run starts.
      const pickedId = payload.judgeInstructionId
      const isPickedFound = world.judgeInstructions.some(
        (entry) => entry.projectId === params.projectId && entry.instruction.id === pickedId,
      )
      if (pickedId !== null && !isPickedFound) return apiError(404)
      const created = buildConversationRun(
        params.projectId,
        {
          agentId: payload.agentId,
          evaluationConversationDatasetId: payload.datasetId,
          evaluationConversationDatasetSubsetId: subsetId,
          status: "pending",
          judgeModel: payload.judgeModel,
          judgeInstructions: payload.judgeInstructions,
          judgeInstructionId: instructionIdOf(
            params.projectId,
            payload.judgeInstructionId,
            payload.judgeInstructions,
          ),
          // As the API: a blank description is none.
          description: payload.description || null,
          summary: null,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        },
        askedRecords.map((record) =>
          buildConversationRunRecord({
            evaluationConversationDatasetRecordId: record.id,
            status: "running",
            input: record.input,
            expectedOutput: record.expectedOutput,
            output: null,
            score: null,
          }),
        ),
      )
      world.conversationRuns.unshift(created)
      return created.run
    }),
    mockRoute(EvalConversationRunsRoutes.updateOne, ({ params, payload }) => {
      const entry = find(params.evaluationConversationRunId)
      if (!entry || entry.projectId !== params.projectId) return apiError(404)
      entry.run.description = payload.description || null
      return entry.run
    }),
    mockRoute(EvalConversationRunsRoutes.executeOne, ({ params }) =>
      setStatus(params.evaluationConversationRunId, "running"),
    ),
    mockRoute(EvalConversationRunsRoutes.retryOne, ({ params }) =>
      setStatus(params.evaluationConversationRunId, "running"),
    ),
    mockRoute(EvalConversationRunsRoutes.cancelOne, ({ params }) =>
      setStatus(params.evaluationConversationRunId, "cancelled"),
    ),
    mockRoute(EvalConversationRunsRoutes.deleteOne, ({ params }) => {
      const index = world.conversationRuns.findIndex(
        (entry) => entry.run.id === params.evaluationConversationRunId,
      )
      if (index === -1) return apiError(404)
      world.conversationRuns.splice(index, 1)
      return { success: true }
    }),
  ]
}
