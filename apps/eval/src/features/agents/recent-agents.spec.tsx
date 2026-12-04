import { describe, expect, it } from "vitest"
import {
  forgetRecentAgents,
  RECENT_AGENTS_MAX,
  readLastAgentId,
  readRecentAgentIds,
  rememberLastAgent,
  withRecentAgent,
} from "./recent-agents"

const firstAgentId = crypto.randomUUID()
const secondAgentId = crypto.randomUUID()
const thirdAgentId = crypto.randomUUID()
const fourthAgentId = crypto.randomUUID()
const fifthAgentId = crypto.randomUUID()
const sixthAgentId = crypto.randomUUID()
/** The one agent the app remembered before it remembered several. */
const formerAgentId = crypto.randomUUID()
const newerAgentId = crypto.randomUUID()

describe("withRecentAgent", () => {
  it("puts the agent first, once, and keeps the five newest", () => {
    expect(withRecentAgent([firstAgentId, secondAgentId, thirdAgentId], secondAgentId)).toEqual([
      secondAgentId,
      firstAgentId,
      thirdAgentId,
    ])
    expect(
      withRecentAgent(
        [firstAgentId, secondAgentId, thirdAgentId, fourthAgentId, fifthAgentId],
        sixthAgentId,
      ),
    ).toEqual([sixthAgentId, firstAgentId, secondAgentId, thirdAgentId, fourthAgentId])
    expect(withRecentAgent([], firstAgentId)).toHaveLength(1)
    expect(RECENT_AGENTS_MAX).toBe(5)
  })
})

describe("the agents remembered on the device", () => {
  it("are read the newest first, and the newest is the one the app opens on", () => {
    forgetRecentAgents()
    expect(readLastAgentId()).toBeNull()

    rememberLastAgent(firstAgentId)
    rememberLastAgent(secondAgentId)
    rememberLastAgent(firstAgentId)

    expect(readRecentAgentIds()).toEqual([firstAgentId, secondAgentId])
    expect(readLastAgentId()).toBe(firstAgentId)
  })

  it("are forgotten together", () => {
    rememberLastAgent(firstAgentId)
    rememberLastAgent(secondAgentId)

    forgetRecentAgents()

    expect(readRecentAgentIds()).toEqual([])
  })

  it("are none when the storage holds something else than a list of ids", () => {
    window.localStorage.setItem("eval.recentAgentIds", '{"not":"a list"}')
    expect(readRecentAgentIds()).toEqual([])

    window.localStorage.setItem("eval.recentAgentIds", "not json")
    expect(readRecentAgentIds()).toEqual([])

    window.localStorage.setItem("eval.recentAgentIds", JSON.stringify([firstAgentId, 3, null]))
    expect(readRecentAgentIds()).toEqual([firstAgentId])
  })

  it("start from the one agent the app remembered before it remembered several", () => {
    window.localStorage.setItem("eval.lastAgentId", formerAgentId)
    expect(readLastAgentId()).toBe(formerAgentId)

    rememberLastAgent(newerAgentId)
    expect(readRecentAgentIds()).toEqual([newerAgentId, formerAgentId])

    forgetRecentAgents()
    expect(readRecentAgentIds()).toEqual([])
  })
})
