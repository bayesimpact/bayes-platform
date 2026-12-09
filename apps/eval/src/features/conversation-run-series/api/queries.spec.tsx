import { EvalConversationRunSeriesRoutes } from "@bayes-platform/eval-contracts"
import { describe, expect, it } from "vitest"
import { createQueryClient } from "@/app/query-client"
import {
  buildConversationRunSeries,
  buildConversationRunSeriesRecord,
  buildConversationRunSeriesStability,
} from "@/test/factories/run-series.factory"
import { mockRoute } from "@/test/msw/mock-route"
import { server } from "@/test/msw/server"
import {
  conversationRunSeriesQueryOptions,
  conversationRunSeriesRecordQueryOptions,
  conversationRunSeriesStabilityQueryOptions,
  projectConversationRunSeriesQueryOptions,
} from "./queries"

const project = { organizationId: crypto.randomUUID(), projectId: crypto.randomUUID() }

/** What the options poll with, for the data a query holds. */
const intervalOf = (refetchInterval: unknown, data: unknown): number | false | undefined =>
  typeof refetchInterval === "function"
    ? refetchInterval({ state: { data, fetchFailureCount: 0 } })
    : undefined

describe("conversationRunSeriesQueryOptions", () => {
  it("polls while the series is running, and no more once it is over", () => {
    const options = conversationRunSeriesQueryOptions({
      ...project,
      evaluationConversationRunSeriesId: crypto.randomUUID(),
    })

    expect(
      intervalOf(options.refetchInterval, buildConversationRunSeries({ status: "running" })),
    ).toBe(3000)
    expect(
      intervalOf(options.refetchInterval, buildConversationRunSeries({ status: "completed" })),
    ).toBe(false)
  })

  it("reads its stability and its records again once the series ends", async () => {
    const params = { ...project, evaluationConversationRunSeriesId: crypto.randomUUID() }
    const series = buildConversationRunSeries({
      id: params.evaluationConversationRunSeriesId,
      status: "running",
    })
    server.use(mockRoute(EvalConversationRunSeriesRoutes.getOne, () => series))
    const queryClient = createQueryClient({ isRetrying: false })
    const stability = conversationRunSeriesStabilityQueryOptions(params, 0)
    const record = conversationRunSeriesRecordQueryOptions(params, "a-row")
    queryClient.setQueryData(stability.queryKey, buildConversationRunSeriesStability())
    queryClient.setQueryData(record.queryKey, buildConversationRunSeriesRecord("a-row"))
    const options = conversationRunSeriesQueryOptions(params)
    await queryClient.fetchQuery(options)
    // Still running: what the page shows stays as it is.
    await queryClient.refetchQueries({ queryKey: options.queryKey })
    expect(queryClient.getQueryState(stability.queryKey)?.isInvalidated).toBe(false)

    series.status = "completed"
    await queryClient.refetchQueries({ queryKey: options.queryKey })

    expect(queryClient.getQueryState(stability.queryKey)?.isInvalidated).toBe(true)
    expect(queryClient.getQueryState(record.queryKey)?.isInvalidated).toBe(true)
    expect(queryClient.getQueryState(options.queryKey)?.isInvalidated).toBe(false)
  })
  it("reads its stability and its records again when a run of the series completes", async () => {
    const params = { ...project, evaluationConversationRunSeriesId: crypto.randomUUID() }
    const series = buildConversationRunSeries({
      id: params.evaluationConversationRunSeriesId,
      status: "running",
      runs: [
        { id: crypto.randomUUID(), position: 1, status: "completed", summary: null },
        { id: crypto.randomUUID(), position: 2, status: "running", summary: null },
      ],
    })
    server.use(mockRoute(EvalConversationRunSeriesRoutes.getOne, () => series))
    const queryClient = createQueryClient({ isRetrying: false })
    const stability = conversationRunSeriesStabilityQueryOptions(params, 0)
    const record = conversationRunSeriesRecordQueryOptions(params, "a-row")
    queryClient.setQueryData(stability.queryKey, buildConversationRunSeriesStability())
    queryClient.setQueryData(record.queryKey, buildConversationRunSeriesRecord("a-row"))
    const options = conversationRunSeriesQueryOptions(params)
    await queryClient.fetchQuery(options)

    series.runs = series.runs.map((run) => ({ ...run, status: "completed" }))
    await queryClient.refetchQueries({ queryKey: options.queryKey })

    expect(queryClient.getQueryState(stability.queryKey)?.isInvalidated).toBe(true)
    expect(queryClient.getQueryState(record.queryKey)?.isInvalidated).toBe(true)
  })
})

describe("conversationRunSeriesStabilityQueryOptions", () => {
  const series = { ...project, evaluationConversationRunSeriesId: crypto.randomUUID() }

  it("never polls on its own: the series' read refreshes it", () => {
    expect(
      intervalOf(conversationRunSeriesStabilityQueryOptions(series, 0).refetchInterval, undefined),
    ).toBeUndefined()
  })

  it("keys each page apart and asks the page it is given", async () => {
    const askedPages: number[] = []
    server.use(
      mockRoute(EvalConversationRunSeriesRoutes.getStability, ({ query }) => {
        askedPages.push(query.page)
        return {
          completedRuns: 0,
          totalRuns: 3,
          figures: { average: null, median: null, min: null, max: null },
          stableRecords: null,
          totalRecords: 0,
          rows: [],
          total: 0,
          page: query.page,
          limit: query.limit,
        }
      }),
    )
    const queryClient = createQueryClient({ isRetrying: false })

    await queryClient.fetchQuery(conversationRunSeriesStabilityQueryOptions(series, 2))

    expect(askedPages).toEqual([2])
    expect(conversationRunSeriesStabilityQueryOptions(series, 1).queryKey).not.toEqual(
      conversationRunSeriesStabilityQueryOptions(series, 2).queryKey,
    )
  })
})

describe("projectConversationRunSeriesQueryOptions", () => {
  it("lists the series newest first and polls while one is running", async () => {
    const older = buildConversationRunSeries({ createdAt: 1000, status: "completed" })
    const newer = buildConversationRunSeries({ createdAt: 2000, status: "running" })
    server.use(mockRoute(EvalConversationRunSeriesRoutes.getAll, () => [older, newer]))
    const queryClient = createQueryClient({ isRetrying: false })
    const options = projectConversationRunSeriesQueryOptions(project)

    const read = await queryClient.fetchQuery(options)

    expect(read.map((series) => series.id)).toEqual([newer.id, older.id])
    expect(intervalOf(options.refetchInterval, read)).toBe(3000)
    expect(intervalOf(options.refetchInterval, [older])).toBe(false)
  })
})
