import { describe, expect, it } from "vitest"
import { describeModelOptionFields, readModelOption, writeModelOption } from "./model-options"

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
