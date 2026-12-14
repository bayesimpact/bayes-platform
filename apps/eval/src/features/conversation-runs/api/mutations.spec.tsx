import { EvalConversationRunsRoutes } from "@bayes-platform/eval-contracts"
import { QueryClientProvider } from "@tanstack/react-query"
import { act, renderHook, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { describe, expect, it } from "vitest"
import { createQueryClient } from "@/app/query-client"
import { CONVERSATION_RUN_SERIES_QUERY_KEY } from "@/lib/run-query-keys"
import { buildConversationRun } from "@/test/factories/conversation-runs.factory"
import { apiError, mockRoute } from "@/test/msw/mock-route"
import { server } from "@/test/msw/server"
import { useCancelConversationRun, useStartConversationRun } from "./mutations"

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={createQueryClient({ isRetrying: false })}>
    {children}
  </QueryClientProvider>
)

describe("useStartConversationRun", () => {
  it("deletes the run it created when the run cannot start, and fails", async () => {
    const project = { organizationId: crypto.randomUUID(), projectId: crypto.randomUUID() }
    const agentId = crypto.randomUUID()
    const datasetId = crypto.randomUUID()
    const { run } = buildConversationRun(project.projectId, {
      agentId,
      evaluationConversationDatasetId: datasetId,
      status: "pending",
    })
    const deletedRunIds: string[] = []
    server.use(
      mockRoute(EvalConversationRunsRoutes.createOne, () => run),
      mockRoute(EvalConversationRunsRoutes.executeOne, () => apiError(500)),
      mockRoute(EvalConversationRunsRoutes.deleteOne, ({ params }) => {
        deletedRunIds.push(params.evaluationConversationRunId)
        return { success: true }
      }),
    )
    const { result } = renderHook(() => useStartConversationRun(project), { wrapper })

    act(() =>
      result.current.mutate({
        agentId,
        agentSettingsRevision: null,
        datasetId,
        judgeModel: "model-large",
        judgeInstructions: null,
        judgeInstructionId: null,
        description: null,
        recordLimit: null,
      }),
    )

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(deletedRunIds).toEqual([run.id])
  })
})

describe("useCancelConversationRun", () => {
  it.each([
    { seriesId: crypto.randomUUID(), isInvalidated: true },
    { seriesId: null, isInvalidated: false },
  ])("reads the series again only for a run of a series: $seriesId", async ({
    seriesId,
    isInvalidated,
  }) => {
    const project = { organizationId: crypto.randomUUID(), projectId: crypto.randomUUID() }
    const { run } = buildConversationRun(project.projectId, {
      agentId: crypto.randomUUID(),
      evaluationConversationDatasetId: crypto.randomUUID(),
      status: "cancelled",
      seriesId,
      seriesPosition: seriesId === null ? null : 1,
    })
    server.use(mockRoute(EvalConversationRunsRoutes.cancelOne, () => run))
    const queryClient = createQueryClient({ isRetrying: false })
    const seriesKey = [
      ...CONVERSATION_RUN_SERIES_QUERY_KEY,
      "series",
      seriesId ?? crypto.randomUUID(),
      "detail",
    ]
    queryClient.setQueryData(seriesKey, {})
    const { result } = renderHook(() => useCancelConversationRun(project), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
      ),
    })

    act(() => result.current.mutate(run.id))

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(queryClient.getQueryState(seriesKey)?.isInvalidated).toBe(isInvalidated)
  })
})
