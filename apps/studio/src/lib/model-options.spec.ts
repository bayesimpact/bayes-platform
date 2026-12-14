import { describe, expect, it } from "vitest"
import {
  describeModelOptionFields,
  optionsForPickedModel,
  readModelOption,
  writeModelOption,
} from "./model-options"

describe("describeModelOptionFields", () => {
  it("reads a temperature with its range, and a thinking level wherever it is nested", () => {
    expect(
      describeModelOptionFields({
        type: "object",
        properties: {
          temperature: { type: "number", minimum: 0, maximum: 2 },
          thinkingConfig: {
            type: "object",
            properties: { thinkingLevel: { type: "string", enum: ["low", "high"] } },
          },
        },
      }),
    ).toEqual({
      temperature: { minimum: 0, maximum: 2 },
      thinkingLevel: { path: ["thinkingConfig", "thinkingLevel"], levels: ["low", "high"] },
    })
  })

  it("finds the names the other providers give a thinking level", () => {
    expect(
      describeModelOptionFields({ properties: { effort: { enum: ["low", "medium"] } } }),
    ).toEqual({ thinkingLevel: { path: ["effort"], levels: ["low", "medium"] } })
  })

  it("offers a zone among the ones the workspace allows, for a model that takes one", () => {
    const schema = {
      properties: {
        providerOptions: {
          properties: { vertex: { properties: { location: { enum: ["eu", "us", "global"] } } } },
        },
      },
    }
    expect(describeModelOptionFields(schema, ["eu", "us"])).toEqual({
      location: { path: ["providerOptions", "vertex", "location"], locations: ["eu", "us"] },
    })
    expect(describeModelOptionFields(schema, null)).toEqual({})
    expect(describeModelOptionFields({}, ["eu"])).toEqual({})
  })

  it("offers no field for a model whose options have none", () => {
    expect(describeModelOptionFields({})).toEqual({})
    expect(describeModelOptionFields({ properties: { constructor: { type: "number" } } })).toEqual(
      {},
    )
  })
})

describe("the options of a model", () => {
  it("are read and written at a path, without touching the rest", () => {
    const options = { temperature: 1, thinkingConfig: { thinkingLevel: "low", other: true } }

    expect(readModelOption(options, ["thinkingConfig", "thinkingLevel"])).toBe("low")
    expect(readModelOption(options, ["missing", "deeper"])).toBeUndefined()
    expect(writeModelOption(options, ["thinkingConfig", "thinkingLevel"], "high")).toEqual({
      temperature: 1,
      thinkingConfig: { thinkingLevel: "high", other: true },
    })
    expect(writeModelOption({}, ["thinkingConfig", "thinkingLevel"], "high")).toEqual({
      thinkingConfig: { thinkingLevel: "high" },
    })
  })
})

describe("optionsForPickedModel", () => {
  /** A model whose thinking level is nested as Gemini nests it, with these levels. */
  const nested = (levels: string[], level: string) => ({
    optionsSchema: {
      type: "object",
      properties: {
        temperature: { type: "number" },
        thinkingConfig: {
          type: "object",
          properties: { thinkingLevel: { type: "string", enum: levels } },
        },
      },
    },
    defaultOptions: { temperature: 1, thinkingConfig: { thinkingLevel: level } },
  })
  /** A model whose thinking level is a top-level effort, as Claude's is. */
  const flat = {
    optionsSchema: {
      type: "object",
      properties: { effort: { type: "string", enum: ["low", "medium", "high"] } },
    },
    defaultOptions: { effort: "medium" },
  }

  it("keeps the thinking level the form holds when the picked model accepts it", () => {
    expect(optionsForPickedModel(flat, { thinkingConfig: { thinkingLevel: "high" } })).toEqual({
      effort: "high",
    })
    expect(optionsForPickedModel(nested(["low", "high"], "low"), { effort: "high" })).toEqual({
      temperature: 1,
      thinkingConfig: { thinkingLevel: "high" },
    })
  })

  it("starts on the picked model's defaults when it does not accept the level, or has none", () => {
    expect(optionsForPickedModel(nested(["low", "high"], "low"), { effort: "medium" })).toEqual({
      temperature: 1,
      thinkingConfig: { thinkingLevel: "low" },
    })
    expect(optionsForPickedModel(flat, { temperature: 0 })).toEqual({ effort: "medium" })
    expect(
      optionsForPickedModel({ optionsSchema: {}, defaultOptions: {} }, { effort: "high" }),
    ).toEqual({})
  })
})
