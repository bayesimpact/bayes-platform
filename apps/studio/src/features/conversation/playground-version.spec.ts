import { afterEach, describe, expect, it, vi } from "vitest"
import { buildAgentVersion } from "@/test/factories/agents.factory"
import {
  chooseRevision,
  chosenRevisionOf,
  effectiveVersionOf,
  forgetChosenRevisions,
  subscribeToChosenRevisions,
} from "./playground-version"

const draft = buildAgentVersion({ revision: 3, isDraft: true })
const saved = buildAgentVersion({ revision: 2, isProduction: true })
const older = buildAgentVersion({ revision: 1 })

afterEach(() => forgetChosenRevisions())

describe("effectiveVersionOf", () => {
  it("runs the draft while the person chose nothing", () => {
    expect(effectiveVersionOf([draft, saved, older], undefined)?.revision).toBe(3)
  })

  it("runs the newest saved version of an agent with no draft", () => {
    expect(effectiveVersionOf([saved, older], undefined)?.revision).toBe(2)
  })

  it("runs the version the person chose", () => {
    expect(effectiveVersionOf([draft, saved, older], 1)?.revision).toBe(1)
  })

  it("takes a choice that left the list, such as an archived version, as no choice", () => {
    expect(effectiveVersionOf([draft, saved], 1)?.revision).toBe(3)
  })

  it("runs nothing while the list is empty", () => {
    expect(effectiveVersionOf([], 2)).toBeNull()
  })
})

describe("the revision a person chooses", () => {
  it("is kept by agent, and tells who listens", () => {
    const listener = vi.fn()
    const unsubscribe = subscribeToChosenRevisions(listener)
    const agentId = crypto.randomUUID()

    chooseRevision(agentId, 2)

    expect(chosenRevisionOf(agentId)).toBe(2)
    expect(chosenRevisionOf(crypto.randomUUID())).toBeUndefined()
    expect(listener).toHaveBeenCalledOnce()
    unsubscribe()
  })
})
