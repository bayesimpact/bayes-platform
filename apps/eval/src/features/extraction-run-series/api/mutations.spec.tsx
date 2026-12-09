import { EvalExtractionRunSeriesRoutes } from "@bayes-platform/eval-contracts"
import { QueryClientProvider } from "@tanstack/react-query"
import { act, renderHook, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { describe, expect, it } from "vitest"
import { createQueryClient } from "@/app/query-client"
import { extractionRunQueryKeyOf } from "@/lib/run-query-keys"
import { buildExtractionRunSeries } from "@/test/factories/run-series.factory"
import { mockRoute } from "@/test/msw/mock-route"
import { server } from "@/test/msw/server"
import {
  useCancelExtractionRunSeries,
  useDeleteExtractionRunSeries,
  useStartExtractionRunSeries,
} from "./mutations"
import { extractionRunSeriesQueryOptions, projectExtractionRunSeriesQueryOptions } from "./queries"

const project = { organizationId: crypto.randomUUID(), projectId: crypto.randomUUID() }

const INPUT = {
  agentId: crypto.randomUUID(),
  agentSettingsRevision: null,
  evaluationExtractionDatasetId: crypto.randomUUID(),
  keyMapping: [
    { agentOutputKey: "title", datasetColumnId: crypto.randomUUID(), mode: "scored" as const },
  ],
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

describe("useStartExtractionRunSeries", () => {
  it("posts the repetitions and the record limit in one call, and returns the series", async () => {
    const series = buildExtractionRunSeries({ repetitions: 3, status: "running" })
    const posted: unknown[] = []
    server.use(
      mockRoute(EvalExtractionRunSeriesRoutes.createOne, ({ payload }) => {
        posted.push(payload)
        return series
      }),
    )
    const { queryClient, wrapper } = setup()
    const { result } = renderHook(() => useStartExtractionRunSeries(project), { wrapper })

    act(() => result.current.mutate(INPUT))

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.id).toBe(series.id)
    expect(posted).toHaveLength(1)
    expect(posted[0]).toMatchObject({ repetitions: 3, recordLimit: null })
    expect(
      queryClient.getQueryData(
        extractionRunSeriesQueryOptions({ ...project, evaluationExtractionRunSeriesId: series.id })
          .queryKey,
      ),
    ).toEqual(series)
  })
})

describe("useCancelExtractionRunSeries", () => {
  it("reads again the queries of each run the answer lists", async () => {
    const series = buildExtractionRunSeries({ status: "cancelled" })
    server.use(mockRoute(EvalExtractionRunSeriesRoutes.cancelOne, () => series))
    const { queryClient, wrapper } = setup()
    const runKeys = series.runs.map((run) => [...extractionRunQueryKeyOf(run.id), "detail"])
    for (const key of runKeys) queryClient.setQueryData(key, {})
    const { result } = renderHook(() => useCancelExtractionRunSeries(project), { wrapper })

    act(() => result.current.mutate(series.id))

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    for (const key of runKeys) {
      expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true)
    }
  })
})

describe("useDeleteExtractionRunSeries", () => {
  it("removes the queries of the series it deletes", async () => {
    const series = buildExtractionRunSeries()
    server.use(mockRoute(EvalExtractionRunSeriesRoutes.deleteOne, () => ({ success: true })))
    const { queryClient, wrapper } = setup()
    const options = extractionRunSeriesQueryOptions({
      ...project,
      evaluationExtractionRunSeriesId: series.id,
    })
    queryClient.setQueryData(options.queryKey, series)
    const { result } = renderHook(() => useDeleteExtractionRunSeries(project), { wrapper })

    act(() => result.current.mutate(series.id))

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(queryClient.getQueryData(options.queryKey)).toBeUndefined()
  })

  it("removes the queries of its runs, which the API deleted with it", async () => {
    const series = buildExtractionRunSeries()
    const otherRunKey = [...extractionRunQueryKeyOf(crypto.randomUUID()), "detail"]
    server.use(mockRoute(EvalExtractionRunSeriesRoutes.deleteOne, () => ({ success: true })))
    const { queryClient, wrapper } = setup()
    // The cache knows the series from the project's list alone.
    queryClient.setQueryData(projectExtractionRunSeriesQueryOptions(project).queryKey, [series])
    const runKeys = series.runs.map((run) => [...extractionRunQueryKeyOf(run.id), "detail"])
    for (const key of [...runKeys, otherRunKey]) queryClient.setQueryData(key, {})
    const { result } = renderHook(() => useDeleteExtractionRunSeries(project), { wrapper })

    act(() => result.current.mutate(series.id))

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    for (const key of runKeys) expect(queryClient.getQueryData(key)).toBeUndefined()
    expect(queryClient.getQueryData(otherRunKey)).toEqual({})
  })
})
