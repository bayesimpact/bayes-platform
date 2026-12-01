import { describe, expect, it } from "vitest"
import {
  forgetRecentAgents,
  RECENT_AGENTS_MAX,
  readLastAgentId,
  readRecentAgentIds,
  rememberLastAgent,
  withRecentAgent,
} from "./recent-agents"

describe("withRecentAgent", () => {
  it("puts the agent first, once, and keeps the five newest", () => {
    expect(withRecentAgent(["a", "b", "c"], "b")).toEqual(["b", "a", "c"])
    expect(withRecentAgent(["a", "b", "c", "d", "e"], "f")).toEqual(["f", "a", "b", "c", "d"])
    expect(withRecentAgent([], "a")).toHaveLength(1)
    expect(RECENT_AGENTS_MAX).toBe(5)
  })
})

describe("the agents remembered on the device", () => {
  it("are read the newest first, and the newest is the one the Desk opens on", () => {
    forgetRecentAgents()
    expect(readLastAgentId()).toBeNull()

    rememberLastAgent("first")
    rememberLastAgent("second")
    rememberLastAgent("first")

    expect(readRecentAgentIds()).toEqual(["first", "second"])
    expect(readLastAgentId()).toBe("first")
  })

  it("are none when the storage holds something else than a list of ids", () => {
    window.localStorage.setItem("desk.recentAgentIds", '{"not":"a list"}')
    expect(readRecentAgentIds()).toEqual([])

    window.localStorage.setItem("desk.recentAgentIds", "not json")
    expect(readRecentAgentIds()).toEqual([])

    window.localStorage.setItem("desk.recentAgentIds", '["kept", 3, null]')
    expect(readRecentAgentIds()).toEqual(["kept"])
  })

  it("start from the one agent the Desk remembered before it remembered several", () => {
    window.localStorage.setItem("desk.lastAgentId", "former")
    expect(readLastAgentId()).toBe("former")

    rememberLastAgent("newer")
    expect(readRecentAgentIds()).toEqual(["newer", "former"])

    forgetRecentAgents()
    expect(readRecentAgentIds()).toEqual([])
  })
})
