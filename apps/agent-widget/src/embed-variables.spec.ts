import { describe, expect, it } from "vitest"
import { embedVariablesKey, parseEmbedVariables } from "./embed-variables"

describe("parseEmbedVariables", () => {
  it("reads a JSON object of texts", () => {
    expect(parseEmbedVariables('{"region":" Europe ","team":"Support"}')).toEqual({
      region: "Europe",
      team: "Support",
    })
  })

  it("leaves out what is no variable", () => {
    expect(parseEmbedVariables('{"region":"Europe","bad name":"x","count":3,"empty":" "}')).toEqual(
      { region: "Europe" },
    )
  })

  it.each([
    undefined,
    "",
    "not json",
    "[]",
    '"Europe"',
    "null",
    '{"count":3}',
  ])("gives nothing for %p", (raw) => {
    expect(parseEmbedVariables(raw)).toBeUndefined()
  })
})

describe("embedVariablesKey", () => {
  it("does not depend on the order of the names", () => {
    expect(embedVariablesKey({ b: "2", a: "1" })).toBe(embedVariablesKey({ a: "1", b: "2" }))
  })

  it("is empty without variables", () => {
    expect(embedVariablesKey(undefined)).toBe("")
  })
})
