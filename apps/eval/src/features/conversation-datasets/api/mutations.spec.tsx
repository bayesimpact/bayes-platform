import {
  CONVERSATION_DATASET_RECORDS_STATUS_MAX,
  EvalConversationDatasetsRoutes,
} from "@bayes-platform/eval-contracts"
import { QueryClientProvider } from "@tanstack/react-query"
import { act, renderHook, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { describe, expect, it } from "vitest"
import { createQueryClient } from "@/app/query-client"
import { CONVERSATION_RUN_SERIES_QUERY_KEY } from "@/lib/run-query-keys"
import { buildConversationDatasetRecord } from "@/test/factories/conversation-datasets.factory"
import { mockRoute } from "@/test/msw/mock-route"
import { server } from "@/test/msw/server"
import {
  useDeleteConversationDatasetSubset,
  useSetConversationDatasetRecordsStatus,
} from "./mutations"

const dataset = {
  organizationId: crypto.randomUUID(),
  projectId: crypto.randomUUID(),
  datasetId: crypto.randomUUID(),
}

describe("useDeleteConversationDatasetSubset", () => {
  it("loads the series again, since the API deletes those that asked the subset", async () => {
    server.use(mockRoute(EvalConversationDatasetsRoutes.deleteSubset, () => ({ success: true })))
    const queryClient = createQueryClient({ isRetrying: false })
    const seriesKey = [...CONVERSATION_RUN_SERIES_QUERY_KEY, "of-project", dataset.projectId]
    queryClient.setQueryData(seriesKey, [])
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )
    const { result } = renderHook(() => useDeleteConversationDatasetSubset(dataset), { wrapper })

    act(() =>
      result.current.mutate({ subsetId: crypto.randomUUID(), query: { records: "unassign" } }),
    )

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(queryClient.getQueryState(seriesKey)?.isInvalidated).toBe(true)
  })
})

describe("useSetConversationDatasetRecordsStatus", () => {
  it("sends more records than one request takes in several, none left out", async () => {
    const sent: string[][] = []
    server.use(
      mockRoute(EvalConversationDatasetsRoutes.setRecordsStatus, ({ payload }) => {
        sent.push(payload.records.map((record) => record.id))
        return { success: true }
      }),
    )
    const queryClient = createQueryClient({ isRetrying: false })
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )
    const { result } = renderHook(() => useSetConversationDatasetRecordsStatus(dataset), {
      wrapper,
    })
    const records = Array.from({ length: CONVERSATION_DATASET_RECORDS_STATUS_MAX + 1 }, () =>
      buildConversationDatasetRecord(),
    )

    act(() => result.current.mutate({ records, status: "validated" }))

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(sent.map((ids) => ids.length)).toEqual([CONVERSATION_DATASET_RECORDS_STATUS_MAX, 1])
    expect(sent.flat()).toEqual(records.map((record) => record.id))
  })
})
