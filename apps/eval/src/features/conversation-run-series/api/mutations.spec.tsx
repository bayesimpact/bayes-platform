import { EvalConversationRunSeriesRoutes } from "@bayes-platform/eval-contracts"
import { QueryClientProvider } from "@tanstack/react-query"
import { act, renderHook, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { describe, expect, it } from "vitest"
import { createQueryClient } from "@/app/query-client"
import { buildConversationRunSeries } from "@/test/factories/run-series.factory"
import { mockRoute } from "@/test/msw/mock-route"
import { server } from "@/test/msw/server"
import { useDeleteConversationRunSeries, useStartConversationRunSeries } from "./mutations"
import { conversationRunSeriesQueryOptions } from "./queries"

const project = { organizationId: crypto.randomUUID(), projectId: crypto.randomUUID() }

const INPUT = {
  agentId: crypto.randomUUID(),
  agentSettingsRevision: null,
  datasetId: crypto.randomUUID(),
  judgeModel: "model-large",
  judgeInstructions: null,
  judgeInstructionId: null,
  description: null,
  repetitions: 3,
  recordLimit: null,
}

function setup() {
  const queryClient = createQueryClient({ isRetrying: false })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  return { queryClient, wrapper }
}

describe("useStartConversationRunSeries", () => {
  it("posts the repetitions and the record limit in one call, and returns the series", async () => {
    const series = buildConversationRunSeries({ repetitions: 3, status: "running" })
    const posted: unknown[] = []
    server.use(
      mockRoute(EvalConversationRunSeriesRoutes.createOne, ({ payload }) => {
        posted.push(payload)
        return series
      }),
    )
    const { queryClient, wrapper } = setup()
    const { result } = renderHook(() => useStartConversationRunSeries(project), { wrapper })

    act(() => result.current.mutate(INPUT))

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.id).toBe(series.id)
    expect(posted).toHaveLength(1)
    expect(posted[0]).toMatchObject({ repetitions: 3, recordLimit: null })
    expect(
      queryClient.getQueryData(
        conversationRunSeriesQueryOptions({
          ...project,
          evaluationConversationRunSeriesId: series.id,
        }).queryKey,
      ),
    ).toEqual(series)
  })
})

describe("useDeleteConversationRunSeries", () => {
  it("removes the queries of the series it deletes", async () => {
    const series = buildConversationRunSeries()
    server.use(mockRoute(EvalConversationRunSeriesRoutes.deleteOne, () => ({ success: true })))
    const { queryClient, wrapper } = setup()
    const options = conversationRunSeriesQueryOptions({
      ...project,
      evaluationConversationRunSeriesId: series.id,
    })
    queryClient.setQueryData(options.queryKey, series)
    const { result } = renderHook(() => useDeleteConversationRunSeries(project), { wrapper })

    act(() => result.current.mutate(series.id))

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(queryClient.getQueryData(options.queryKey)).toBeUndefined()
  })
})
