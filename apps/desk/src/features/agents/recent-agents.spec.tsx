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
    const first = crypto.randomUUID()
    const second = crypto.randomUUID()
    const third = crypto.randomUUID()
    const fourth = crypto.randomUUID()
    const fifth = crypto.randomUUID()
    const sixth = crypto.randomUUID()

    expect(withRecentAgent([first, second, third], second)).toEqual([second, first, third])
    expect(withRecentAgent([first, second, third, fourth, fifth], sixth)).toEqual([
      sixth,
      first,
      second,
      third,
      fourth,
    ])
    expect(withRecentAgent([], first)).toHaveLength(1)
    expect(RECENT_AGENTS_MAX).toBe(5)
  })
})

describe("the agents remembered on the device", () => {
  it("are read the newest first, and the newest is the one the Desk opens on", () => {
    const firstAgentId = crypto.randomUUID()
    const secondAgentId = crypto.randomUUID()
    forgetRecentAgents()
    expect(readLastAgentId()).toBeNull()

    rememberLastAgent(firstAgentId)
    rememberLastAgent(secondAgentId)
    rememberLastAgent(firstAgentId)

    expect(readRecentAgentIds()).toEqual([firstAgentId, secondAgentId])
    expect(readLastAgentId()).toBe(firstAgentId)
  })

  it("are none when the storage holds something else than a list of ids", () => {
    const keptAgentId = crypto.randomUUID()
    window.localStorage.setItem("desk.recentAgentIds", '{"not":"a list"}')
    expect(readRecentAgentIds()).toEqual([])

    window.localStorage.setItem("desk.recentAgentIds", "not json")
    expect(readRecentAgentIds()).toEqual([])

    window.localStorage.setItem("desk.recentAgentIds", JSON.stringify([keptAgentId, 3, null]))
    expect(readRecentAgentIds()).toEqual([keptAgentId])
  })

  it("start from the one agent the Desk remembered before it remembered several", () => {
    const formerAgentId = crypto.randomUUID()
    const newerAgentId = crypto.randomUUID()
    window.localStorage.setItem("desk.lastAgentId", formerAgentId)
    expect(readLastAgentId()).toBe(formerAgentId)

    rememberLastAgent(newerAgentId)
    expect(readRecentAgentIds()).toEqual([newerAgentId, formerAgentId])

    forgetRecentAgents()
    expect(readRecentAgentIds()).toEqual([])
  })
})
