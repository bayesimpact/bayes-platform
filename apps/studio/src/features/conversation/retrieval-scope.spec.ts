import { describe, expect, it } from "vitest"
import { retrievalScopesOf } from "./retrieval-scope"

const tagNamed = (name: string) => ({ id: crypto.randomUUID(), name })

describe("retrievalScopesOf", () => {
  it("offers each scope tag, without its prefix, in order", () => {
    const tags = [tagNamed("scope:team:support"), tagNamed("Pricing"), tagNamed("scope:team:sales")]

    expect(retrievalScopesOf(tags, [])).toEqual(["team:sales", "team:support"])
  })

  it("leaves out a tag the agent searches by, which would find nothing", () => {
    const corpus = tagNamed("scope:approved")
    const tags = [corpus, tagNamed("scope:team:sales")]

    expect(retrievalScopesOf(tags, [corpus.id])).toEqual(["team:sales"])
  })

  it("leaves out a name two tags share, and a value the API refuses", () => {
    const tags = [
      tagNamed("scope:team:sales"),
      tagNamed("scope:team:sales"),
      tagNamed("scope:"),
      tagNamed("scope:two words"),
      tagNamed("scope:-dash-first"),
      tagNamed("scope:team:support"),
    ]

    expect(retrievalScopesOf(tags, [])).toEqual(["team:support"])
  })
})
