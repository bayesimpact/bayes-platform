import { describe, expect, it } from "vitest"
import { buildAgentModels } from "@/test/factories/agents.factory"
import {
  filterModelOptions,
  hasPriorityTier,
  isChoiceAvailable,
  isTemperatureValid,
  modelNameOf,
  modelOptionsOf,
} from "./model-choices"

const catalog = buildAgentModels()

describe("modelOptionsOf", () => {
  it("lists the models the project offers by vendor, then the models the workspace added", () => {
    const options = modelOptionsOf(catalog, { model: "model-small", customModelId: null })

    expect(options.map((option) => [option.vendor, option.name, option.tags])).toEqual([
      ["Google", "model-small", ["recommended", "reasoning"]],
      ["Anthropic", "model-large", ["outsideEu", "reasoning"]],
      [null, "Team model", ["selfHosted"]],
    ])
    // An added model shows the model of the platform it runs under its name.
    expect(options.at(-1)?.modelId).toBe("model-small")
  })

  it("keeps the agent's model in the list, off, once the project no longer offers it", () => {
    const options = modelOptionsOf(catalog, { model: "model-retired", customModelId: null })
    const retired = options.find((option) => option.modelId === "model-retired")

    expect(retired).toMatchObject({
      isDisabled: true,
      retirement: { day: "2026-01-31", replacement: "model-small", isPast: true },
    })
  })

  it("says a retirement is to come until its day is past", () => {
    const options = modelOptionsOf(
      catalog,
      { model: "model-retired", customModelId: null },
      { today: "2026-01-31" },
    )

    expect(options.find((option) => option.modelId === "model-retired")?.retirement?.isPast).toBe(
      false,
    )
  })

  it("marks the model the agent calls on the priority tier", () => {
    const options = modelOptionsOf(
      catalog,
      { model: "model-small", customModelId: null },
      { priorityModel: "model-small" },
    )

    expect(options.filter((option) => option.tags.includes("priority"))).toHaveLength(1)
  })

  it("names a model of the platform as the apps do, with its id beside", () => {
    expect(modelNameOf("claude-haiku-5-5")).toBe("Claude Haiku 5.5")
    expect(modelNameOf("a-model-to-come")).toBe("a-model-to-come")
  })
})

describe("filterModelOptions", () => {
  const options = modelOptionsOf(catalog, { model: "model-small", customModelId: null })
  const namesOf = (search: string) =>
    filterModelOptions(options, search, "Models of this workspace").map((option) => option.name)

  it("keeps the lines whose name, id or heading holds every word, accents aside", () => {
    expect(namesOf("")).toHaveLength(3)
    expect(namesOf("LARGE")).toEqual(["model-large"])
    expect(namesOf("google small")).toEqual(["model-small"])
    expect(namesOf("wörkspace")).toEqual(["Team model"])
    expect(namesOf("nothing")).toEqual([])
  })
})

describe("isTemperatureValid", () => {
  it("takes a number within the range of the model, and anything for a model with none", () => {
    expect(isTemperatureValid(catalog, "model-small", 1.2)).toBe(true)
    expect(isTemperatureValid(catalog, "model-small", 2.5)).toBe(false)
    expect(isTemperatureValid(catalog, "model-small", Number.NaN)).toBe(false)
    expect(isTemperatureValid(catalog, "model-small", undefined)).toBe(false)
    expect(isTemperatureValid(catalog, "model-large", undefined)).toBe(true)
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
