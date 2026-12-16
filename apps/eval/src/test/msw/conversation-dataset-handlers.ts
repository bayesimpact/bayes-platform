import { EvalConversationDatasetsRoutes } from "@bayes-platform/eval-contracts"
import {
  buildConversationDataset,
  buildConversationDatasetRecord,
  type ConversationDatasetRecord,
  conversationDatasetOutputOf,
} from "../factories/conversation-datasets.factory"
import type { EvalWorld } from "../factories/eval-world.factory"
import { apiError, mockRoute } from "./mock-route"

/**
 * The conversation datasets of a project and their records: list, create, change, duplicate,
 * delete.
 */
export function conversationDatasetHandlers(world: EvalWorld) {
  const find = (datasetId: string) =>
    world.conversationDatasets.find((entry) => entry.dataset.id === datasetId)
  const touch = (datasetId: string) => {
    const entry = find(datasetId)
    if (entry) entry.dataset.updatedAt = Date.now()
  }
  // As the API: a subset of another dataset is not found.
  const isSubsetMissing = (entry: ConversationDatasetRecord, subsetId: string | null | undefined) =>
    typeof subsetId === "string" && !entry.subsets.some((subset) => subset.id === subsetId)
  const subsetOutputOf = (entry: ConversationDatasetRecord, subsetId: string) => {
    const subset = conversationDatasetOutputOf(entry).subsets.find(
      (candidate) => candidate.id === subsetId,
    )
    return subset ?? apiError(404)
  }
  return [
    mockRoute(EvalConversationDatasetsRoutes.getAll, ({ params }) =>
      world.conversationDatasets
        .filter((entry) => entry.projectId === params.projectId)
        .map(conversationDatasetOutputOf),
    ),
    mockRoute(EvalConversationDatasetsRoutes.createOne, ({ params, payload }) => {
      world.conversationDatasets.push(
        buildConversationDataset(params.projectId, {
          name: payload.name,
          updatedAt: Date.now(),
        }),
      )
      return { success: true }
    }),
    mockRoute(EvalConversationDatasetsRoutes.renameOne, ({ params, payload }) => {
      const entry = find(params.datasetId)
      if (!entry) return apiError(404)
      entry.dataset.name = payload.name
      touch(params.datasetId)
      return { success: true }
    }),
    mockRoute(EvalConversationDatasetsRoutes.duplicateOne, ({ params, payload }) => {
      const entry = find(params.datasetId)
      if (!entry) return apiError(404)
      // The copy's subsets are copies too, and each copied record goes to the copy of its subset.
      const subsetIds = new Map(
        entry.subsets.map((subset) => [subset.id, crypto.randomUUID()] as const),
      )
      const copy = buildConversationDataset(
        params.projectId,
        { name: payload.name, updatedAt: Date.now() },
        entry.records.map((record) => ({
          ...record,
          id: crypto.randomUUID(),
          subsetId: record.subsetId === null ? null : (subsetIds.get(record.subsetId) ?? null),
        })),
        entry.subsets.map((subset) => ({
          id: subsetIds.get(subset.id) ?? crypto.randomUUID(),
          name: subset.name,
        })),
      )
      world.conversationDatasets.push(copy)
      return conversationDatasetOutputOf(copy)
    }),
    mockRoute(EvalConversationDatasetsRoutes.deleteOne, ({ params }) => {
      const index = world.conversationDatasets.findIndex(
        (entry) => entry.dataset.id === params.datasetId,
      )
      if (index === -1) return apiError(404)
      world.conversationDatasets.splice(index, 1)
      return { success: true }
    }),
    mockRoute(EvalConversationDatasetsRoutes.getRecords, ({ params, query }) => {
      const entry = find(params.datasetId)
      if (!entry) return apiError(404)
      const start = query.page * query.limit
      return {
        records: entry.records.slice(start, start + query.limit),
        total: entry.records.length,
        page: query.page,
        limit: query.limit,
      }
    }),
    mockRoute(EvalConversationDatasetsRoutes.createRecord, ({ params, payload }) => {
      const entry = find(params.datasetId)
      if (!entry || isSubsetMissing(entry, payload.subsetId)) return apiError(404)
      entry.records.push(
        buildConversationDatasetRecord({ ...payload, subsetId: payload.subsetId ?? null }),
      )
      touch(params.datasetId)
      return { success: true }
    }),
    mockRoute(EvalConversationDatasetsRoutes.createRecords, ({ params, payload }) => {
      const entry = find(params.datasetId)
      if (!entry || isSubsetMissing(entry, payload.subsetId)) return apiError(404)
      const subsetId = payload.subsetId ?? null
      entry.records.push(
        ...payload.records.map((record) => buildConversationDatasetRecord({ ...record, subsetId })),
      )
      touch(params.datasetId)
      return { success: true }
    }),
    mockRoute(EvalConversationDatasetsRoutes.moveRecords, ({ params, payload }) => {
      const entry = find(params.datasetId)
      if (!entry || isSubsetMissing(entry, payload.subsetId)) return apiError(404)
      const moved = entry.records.filter((record) => payload.recordIds.includes(record.id))
      // As the API: all the records or none, when one is not a record of the dataset.
      if (moved.length !== new Set(payload.recordIds).size) return apiError(404)
      for (const record of moved) record.subsetId = payload.subsetId
      touch(params.datasetId)
      return { success: true }
    }),
    mockRoute(EvalConversationDatasetsRoutes.setRecordsStatus, ({ params, payload }) => {
      const entry = find(params.datasetId)
      if (!entry) return apiError(404)
      const hashes = new Map(payload.records.map((record) => [record.id, record.contentHash]))
      const changed = entry.records.filter((record) => hashes.has(record.id))
      // As the API: all the records or none, when one is not a record of the dataset, or when its
      // texts are not those the person read.
      if (changed.length !== hashes.size) return apiError(404)
      if (changed.some((record) => record.contentHash !== hashes.get(record.id))) {
        return apiError(409)
      }
      for (const record of changed) record.status = payload.status
      touch(params.datasetId)
      return { success: true }
    }),
    mockRoute(EvalConversationDatasetsRoutes.updateRecord, ({ params, payload }) => {
      const entry = find(params.datasetId)
      const record = entry?.records.find((candidate) => candidate.id === params.recordId)
      if (!entry || !record || isSubsetMissing(entry, payload.subsetId)) return apiError(404)
      // As the API: a subset left out keeps the record's.
      const { subsetId, ...fields } = payload
      // As the API: other texts put the record back to draft.
      if (fields.input !== record.input || fields.expectedOutput !== record.expectedOutput) {
        record.status = "draft"
      }
      Object.assign(
        record,
        buildConversationDatasetRecord({ ...record, ...fields }),
        subsetId === undefined ? {} : { subsetId },
      )
      touch(params.datasetId)
      return { success: true }
    }),
    mockRoute(EvalConversationDatasetsRoutes.deleteRecord, ({ params }) => {
      const entry = find(params.datasetId)
      const index = entry?.records.findIndex((candidate) => candidate.id === params.recordId) ?? -1
      if (!entry || index === -1) return apiError(404)
      entry.records.splice(index, 1)
      touch(params.datasetId)
      return { success: true }
    }),
    mockRoute(EvalConversationDatasetsRoutes.createSubset, ({ params, payload }) => {
      const entry = find(params.datasetId)
      if (!entry) return apiError(404)
      if (isSubsetNameTaken(entry, payload.name)) return apiError(409)
      const subset = { id: crypto.randomUUID(), name: payload.name }
      entry.subsets.push(subset)
      touch(params.datasetId)
      return subsetOutputOf(entry, subset.id)
    }),
    mockRoute(EvalConversationDatasetsRoutes.renameSubset, ({ params, payload }) => {
      const entry = find(params.datasetId)
      const subset = entry?.subsets.find((candidate) => candidate.id === params.subsetId)
      if (!entry || !subset) return apiError(404)
      if (isSubsetNameTaken(entry, payload.name, subset.id)) return apiError(409)
      subset.name = payload.name
      touch(params.datasetId)
      return subsetOutputOf(entry, subset.id)
    }),
    // As the API: the subset's records and the runs that asked it go with it.
    mockRoute(EvalConversationDatasetsRoutes.deleteSubset, ({ params, query }) => {
      const entry = find(params.datasetId)
      if (!entry || !entry.subsets.some((subset) => subset.id === params.subsetId)) {
        return apiError(404)
      }
      // As the API: the records go with the subset, leave it for none, or move to another one.
      const moveToSubsetId = query.records === "move" ? (query.moveToSubsetId ?? null) : null
      if (moveToSubsetId === params.subsetId) return apiError(422)
      if (query.records === "move" && isSubsetMissing(entry, moveToSubsetId)) return apiError(404)
      entry.subsets = entry.subsets.filter((subset) => subset.id !== params.subsetId)
      if (query.records === "delete") {
        entry.records = entry.records.filter((record) => record.subsetId !== params.subsetId)
      } else {
        for (const record of entry.records) {
          if (record.subsetId === params.subsetId) record.subsetId = moveToSubsetId
        }
      }
      // As the API: the runs and the series that asked the subset go with it.
      world.conversationRuns = world.conversationRuns.filter(
        (run) => run.run.evaluationConversationDatasetSubsetId !== params.subsetId,
      )
      world.conversationRunSeries = world.conversationRunSeries.filter(
        (entry) => entry.series.subsetId !== params.subsetId,
      )
      touch(params.datasetId)
      return { success: true }
    }),
  ]
}

/** As the API: another subset of the dataset has the name, whatever its case. */
function isSubsetNameTaken(
  entry: { subsets: Array<{ id: string; name: string }> },
  name: string,
  exceptSubsetId?: string,
): boolean {
  const key = name.trim().toLowerCase()
  return entry.subsets.some(
    (subset) => subset.id !== exceptSubsetId && subset.name.trim().toLowerCase() === key,
  )
}
