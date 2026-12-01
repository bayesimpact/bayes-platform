import { describe, expect, it } from "vitest"
import {
  forgetAgent,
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
  it("are read the newest first, and the newest is the one the app opens on", () => {
    forgetRecentAgents()
    expect(readLastAgentId()).toBeNull()

    rememberLastAgent("first")
    rememberLastAgent("second")
    rememberLastAgent("first")

    expect(readRecentAgentIds()).toEqual(["first", "second"])
    expect(readLastAgentId()).toBe("first")
  })

  it("forget an agent, such as one just deleted, and keep the others", () => {
    forgetRecentAgents()
    rememberLastAgent("first")
    rememberLastAgent("second")

    forgetAgent("second")

    expect(readRecentAgentIds()).toEqual(["first"])
  })

  it("are none when the storage holds something else than a list of ids", () => {
    window.localStorage.setItem("studio.recentAgentIds", '{"not":"a list"}')
    expect(readRecentAgentIds()).toEqual([])

    window.localStorage.setItem("studio.recentAgentIds", "not json")
    expect(readRecentAgentIds()).toEqual([])

    window.localStorage.setItem("studio.recentAgentIds", '["kept", 3, null]')
    expect(readRecentAgentIds()).toEqual(["kept"])
  })
})
