import { describe, expect, it } from "vitest"
import { buildAgentModels } from "@/test/factories/agents.factory"
import { hasPriorityTier, isChoiceAvailable, modelOptionsOf } from "./model-choices"

const catalog = buildAgentModels()

describe("modelOptionsOf", () => {
  it("lists the models the project offers by vendor, then the models the workspace added", () => {
    const options = modelOptionsOf(catalog, { model: "model-small", customModelId: null })

    expect(options.map((option) => [option.vendor, option.label, option.tags])).toEqual([
      ["Google", "model-small", ["recommended"]],
      ["Anthropic", "model-large", ["outsideEu"]],
      [null, "Team model", ["selfHosted"]],
    ])
  })

  it("keeps the agent's model in the list, off, once the project no longer offers it", () => {
    const options = modelOptionsOf(catalog, { model: "model-retired", customModelId: null })
    const retired = options.find((option) => option.label === "model-retired")

    expect(retired).toMatchObject({ isDisabled: true, retiresOn: "2026-01-31" })
  })
})

describe("what the catalog says of a choice", () => {
  it("tells whether the project still offers it", () => {
    expect(isChoiceAvailable(catalog, { model: "model-small", customModelId: null })).toBe(true)
    expect(isChoiceAvailable(catalog, { model: "model-retired", customModelId: null })).toBe(false)
    expect(
      isChoiceAvailable(catalog, { model: "model-small", customModelId: crypto.randomUUID() }),
    ).toBe(false)
  })

  it("gives the priority tier to the providers that have one, never to an added model", () => {
    const [added] = catalog.customModels
    expect(hasPriorityTier(catalog, { model: "model-small", customModelId: null })).toBe(true)
    expect(hasPriorityTier(catalog, { model: "model-large", customModelId: null })).toBe(false)
    expect(
      hasPriorityTier(catalog, { model: "model-small", customModelId: added?.id ?? null }),
    ).toBe(false)
  })
})
