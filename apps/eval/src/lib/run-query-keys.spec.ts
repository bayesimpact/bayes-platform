import { QueryClient } from "@tanstack/react-query"
import { describe, expect, it } from "vitest"
import {
  CONVERSATION_RUNS_QUERY_KEY,
  conversationRunQueryKeyOf,
  removeConversationRunsOfSubset,
} from "./run-query-keys"

describe("removeConversationRunsOfSubset", () => {
  const subsetId = crypto.randomUUID()
  const runOf = (runSubsetId: string | null) => ({
    id: crypto.randomUUID(),
    evaluationConversationDatasetSubsetId: runSubsetId,
  })

  it("removes the queries of the subset's runs the cache knows, and keeps the others", () => {
    const queryClient = new QueryClient()
    const listedRun = runOf(subsetId)
    const openedRun = runOf(subsetId)
    const otherRun = runOf(null)
    const listKey = [...CONVERSATION_RUNS_QUERY_KEY, "project", "organization", "project"]
    queryClient.setQueryData(listKey, [listedRun, otherRun])
    queryClient.setQueryData([...conversationRunQueryKeyOf(listedRun.id), "records"], [])
    queryClient.setQueryData([...conversationRunQueryKeyOf(openedRun.id), "detail"], openedRun)
    queryClient.setQueryData([...conversationRunQueryKeyOf(otherRun.id), "detail"], otherRun)

    removeConversationRunsOfSubset(queryClient, subsetId)

    expect(queryClient.getQueryData([...conversationRunQueryKeyOf(listedRun.id), "records"])).toBe(
      undefined,
    )
    expect(queryClient.getQueryData([...conversationRunQueryKeyOf(openedRun.id), "detail"])).toBe(
      undefined,
    )
    expect(queryClient.getQueryData([...conversationRunQueryKeyOf(otherRun.id), "detail"])).toEqual(
      otherRun,
    )
    // The list is invalidated, not removed: it loads again without the deleted runs.
    expect(queryClient.getQueryData(listKey)).toEqual([listedRun, otherRun])
  })
})
