import {
  CONVERSATION_DATASET_RECORDS_STATUS_MAX,
  type ConversationDatasetParamsDto,
  type ConversationDatasetRecordInputDto,
  type ConversationDatasetRecordOutputDto,
  type ConversationDatasetRecordStatusDto,
  type ConversationDatasetRecordsInputDto,
  type ConversationDatasetRecordsMoveInputDto,
  type ConversationDatasetSubsetDeleteQueryDto,
  type DatasetNameInputDto,
  EvalConversationDatasetsRoutes,
  type ProjectParamsDto,
} from "@bayes-platform/eval-contracts"
import { type QueryClient, useMutation, useQueryClient } from "@tanstack/react-query"
import { scheduleKeys } from "@/features/schedules"
import { apiRequest } from "@/lib/api-client"
import {
  CONVERSATION_RUN_SERIES_QUERY_KEY,
  CONVERSATION_RUNS_QUERY_KEY,
  removeConversationRunsOfSubset,
} from "@/lib/run-query-keys"
import { conversationDatasetKeys } from "./keys"
import { conversationDatasetRecordsQueryOptions } from "./queries"

/** A dataset, and the name a rename or a copy gives it. */
type DatasetAndName = DatasetNameInputDto & Pick<ConversationDatasetParamsDto, "datasetId">

/** A dataset's records changed: they load again, and the list, which counts them. */
const invalidateRecords = (queryClient: QueryClient, dataset: ConversationDatasetParamsDto) =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: conversationDatasetKeys.records(dataset) }),
    queryClient.invalidateQueries({ queryKey: conversationDatasetKeys.ofProject(dataset) }),
  ])

/** Creates an empty dataset, then loads the project's list again. */
export function useCreateConversationDataset(project: ProjectParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: DatasetNameInputDto) =>
      apiRequest(EvalConversationDatasetsRoutes.createOne, { params: project, body }),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: conversationDatasetKeys.ofProject(project) }),
  })
}

/** Renames a dataset, then loads the project's list again. */
export function useRenameConversationDataset(project: ProjectParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ datasetId, name }: DatasetAndName) =>
      apiRequest(EvalConversationDatasetsRoutes.renameOne, {
        params: { ...project, datasetId },
        body: { name },
      }),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: conversationDatasetKeys.ofProject(project) }),
  })
}

/**
 * Copies a dataset and its records under a new name, then loads the project's list again, which
 * holds the copy. Its runs stay with the original.
 */
export function useDuplicateConversationDataset(project: ProjectParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ datasetId, name }: DatasetAndName) =>
      apiRequest(EvalConversationDatasetsRoutes.duplicateOne, {
        params: { ...project, datasetId },
        body: { name },
      }),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: conversationDatasetKeys.ofProject(project) }),
  })
}

/**
 * Deletes a dataset with its records: its own queries go, so a step back does not show it. The
 * API deletes its runs and series with it, so they load again too.
 */
export function useDeleteConversationDataset(project: ProjectParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (datasetId: string) =>
      apiRequest(EvalConversationDatasetsRoutes.deleteOne, { params: { ...project, datasetId } }),
    onSuccess: (_answer, datasetId) =>
      queryClient.removeQueries({
        queryKey: conversationDatasetKeys.records({ ...project, datasetId }),
      }),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: conversationDatasetKeys.ofProject(project) }),
        queryClient.invalidateQueries({ queryKey: CONVERSATION_RUNS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: CONVERSATION_RUN_SERIES_QUERY_KEY }),
        queryClient.invalidateQueries({
          queryKey: scheduleKeys.ofProject(project, "conversation"),
        }),
      ]),
  })
}

/** Adds a record to a dataset. */
export function useCreateConversationDatasetRecord(dataset: ConversationDatasetParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: ConversationDatasetRecordInputDto) =>
      apiRequest(EvalConversationDatasetsRoutes.createRecord, { params: dataset, body }),
    onSettled: () => invalidateRecords(queryClient, dataset),
  })
}

/** Adds several records to a dataset at once, all in one of its subsets or in none. */
export function useCreateConversationDatasetRecords(dataset: ConversationDatasetParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: ConversationDatasetRecordsInputDto) =>
      apiRequest(EvalConversationDatasetsRoutes.createRecords, { params: dataset, body }),
    onSettled: () => invalidateRecords(queryClient, dataset),
  })
}

/** Changes a record of a dataset. */
export function useUpdateConversationDatasetRecord(dataset: ConversationDatasetParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ recordId, ...body }: ConversationDatasetRecordInputDto & { recordId: string }) =>
      apiRequest(EvalConversationDatasetsRoutes.updateRecord, {
        params: { ...dataset, recordId },
        body,
      }),
    onSettled: () => invalidateRecords(queryClient, dataset),
  })
}

/** Moves records of a dataset to one of its subsets, or takes them out of their subset. */
export function useMoveConversationDatasetRecords(dataset: ConversationDatasetParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: ConversationDatasetRecordsMoveInputDto) =>
      apiRequest(EvalConversationDatasetsRoutes.moveRecords, { params: dataset, body }),
    onSettled: () => invalidateRecords(queryClient, dataset),
  })
}

/** A change of status that stopped on the way: the records of the first requests changed. */
export class SomeRecordsStatusChangedError extends Error {}

/**
 * Sets the status of records of a dataset, however many: one request after the other, each with as
 * many records as the API takes, all of them or none. The first that fails stops there, with a
 * `SomeRecordsStatusChangedError` once others went through.
 *
 * A success writes the status in the cached records, and they load again behind the page: a large
 * dataset takes many requests, which the next change must not wait for.
 */
export function useSetConversationDatasetRecordsStatus(dataset: ConversationDatasetParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      records,
      status,
    }: {
      /** The records as the person reads them: the API refuses one whose texts changed since. */
      records: ConversationDatasetRecordOutputDto[]
      status: ConversationDatasetRecordStatusDto
    }) => {
      for (
        let start = 0;
        start < records.length;
        start += CONVERSATION_DATASET_RECORDS_STATUS_MAX
      ) {
        try {
          await apiRequest(EvalConversationDatasetsRoutes.setRecordsStatus, {
            params: dataset,
            body: {
              records: records
                .slice(start, start + CONVERSATION_DATASET_RECORDS_STATUS_MAX)
                .map(({ id, contentHash }) => ({ id, contentHash })),
              status,
            },
          })
        } catch (error) {
          if (start === 0) throw error
          throw new SomeRecordsStatusChangedError("Some of the records changed", { cause: error })
        }
      }
    },
    onSuccess: (_answer, { records, status }) => {
      const changedIds = new Set(records.map((record) => record.id))
      queryClient.setQueryData(
        conversationDatasetRecordsQueryOptions(dataset).queryKey,
        (cachedRecords) =>
          cachedRecords?.map((record) =>
            changedIds.has(record.id) ? { ...record, status } : record,
          ),
      )
    },
    onSettled: (_answer, error) => {
      const refreshed = invalidateRecords(queryClient, dataset)
      // After a failure, the message waits for the records as they are now.
      return error ? refreshed : undefined
    },
  })
}

/** Deletes a record of a dataset. */
export function useDeleteConversationDatasetRecord(dataset: ConversationDatasetParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (recordId: string) =>
      apiRequest(EvalConversationDatasetsRoutes.deleteRecord, {
        params: { ...dataset, recordId },
      }),
    onSettled: () => invalidateRecords(queryClient, dataset),
  })
}

/** Creates an empty subset of a dataset, then loads the project's list again, which holds it. */
export function useCreateConversationDatasetSubset(dataset: ConversationDatasetParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: DatasetNameInputDto) =>
      apiRequest(EvalConversationDatasetsRoutes.createSubset, { params: dataset, body }),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: conversationDatasetKeys.ofProject(dataset) }),
  })
}

/** Renames a subset of a dataset, then loads the project's list again. */
export function useRenameConversationDatasetSubset(dataset: ConversationDatasetParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ subsetId, name }: DatasetNameInputDto & { subsetId: string }) =>
      apiRequest(EvalConversationDatasetsRoutes.renameSubset, {
        params: { ...dataset, subsetId },
        body: { name },
      }),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: conversationDatasetKeys.ofProject(dataset) }),
  })
}

/**
 * Deletes a subset of a dataset, and its records, or keeps them in the dataset, or moves them to
 * another subset, as `query` says. The API deletes the runs and the series that asked it, so the
 * runs and the series load again too.
 */
export function useDeleteConversationDatasetSubset(dataset: ConversationDatasetParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      subsetId,
      query,
    }: {
      subsetId: string
      query: ConversationDatasetSubsetDeleteQueryDto
    }) =>
      apiRequest(EvalConversationDatasetsRoutes.deleteSubset, {
        params: { ...dataset, subsetId },
        query,
      }),
    // The runs that asked the subset went with it.
    onSuccess: (_data, { subsetId }) => removeConversationRunsOfSubset(queryClient, subsetId),
    onSettled: () =>
      Promise.all([
        invalidateRecords(queryClient, dataset),
        queryClient.invalidateQueries({ queryKey: CONVERSATION_RUNS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: CONVERSATION_RUN_SERIES_QUERY_KEY }),
        queryClient.invalidateQueries({
          queryKey: scheduleKeys.ofProject(dataset, "conversation"),
        }),
      ]),
  })
}
