import { describe, expect, it } from "vitest"
import { decodeVariables, encodeVariables, parseVariables } from "./variables"

describe("parseVariables", () => {
  it("keeps an object of strings", () => {
    expect(parseVariables('{"person":"Sam","organization":"A printer"}')).toEqual({
      person: "Sam",
      organization: "A printer",
    })
  })

  it("drops what is not an object of strings", () => {
    expect(parseVariables("not json")).toBeUndefined()
    expect(parseVariables('["a"]')).toBeUndefined()
    expect(parseVariables('{"count":3}')).toBeUndefined()
    expect(parseVariables('{"person":"Sam","count":3}')).toEqual({ person: "Sam" })
  })
})

describe("encodeVariables and decodeVariables", () => {
  it("round-trip accented text through a URL-safe string", () => {
    const variables = { person: "Élodie", organization: "Équipe d'à côté" }
    const encoded = encodeVariables(variables)
    expect(encoded).toMatch(/^[\w-]+$/)
    expect(decodeVariables(encoded)).toEqual(variables)
  })

  it("returns undefined for a damaged parameter", () => {
    expect(decodeVariables("%%%")).toBeUndefined()
    expect(decodeVariables(null)).toBeUndefined()
  })
})
