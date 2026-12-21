import { describe, expect, it } from "vitest"
import {
  embedVariablesFragment,
  embedVariablesKey,
  parseEmbedVariables,
  readEmbedVariablesFragment,
} from "./embed-variables"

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

describe("the variables in the frame's URL", () => {
  it("travel in the fragment, which no server sees, and come back as they were", () => {
    const variables = { region: "Europe & Asia", customer_name: "Ada #1 = 100%" }
    const frameUrl = new URL(
      `https://widget.example.org/index.html?embedToken=token${embedVariablesFragment(variables)}`,
    )

    expect(frameUrl.search).toBe("?embedToken=token")
    expect(parseEmbedVariables(readEmbedVariablesFragment(frameUrl.hash))).toEqual(variables)
  })

  it("add nothing to the URL without variables", () => {
    expect(embedVariablesFragment(undefined)).toBe("")
    expect(readEmbedVariablesFragment("")).toBeUndefined()
  })

  it("are not read from a fragment that holds something else", () => {
    expect(readEmbedVariablesFragment("#section")).toBeUndefined()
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
