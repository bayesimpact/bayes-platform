import { EvalConversationDatasetsRoutes } from "@bayes-platform/eval-contracts"
import { QueryClientProvider } from "@tanstack/react-query"
import { act, renderHook, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { describe, expect, it } from "vitest"
import { createQueryClient } from "@/app/query-client"
import { CONVERSATION_RUN_SERIES_QUERY_KEY } from "@/lib/run-query-keys"
import { mockRoute } from "@/test/msw/mock-route"
import { server } from "@/test/msw/server"
import { useDeleteConversationDatasetSubset } from "./mutations"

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
