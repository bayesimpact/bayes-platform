import { resolveRetrievalScope, resolveSubAgentRetrievalScope } from "./retrieval-scope"

const SCOPED_INSTRUCTIONS = "Answer about the region {{retrieval_scope}}."

describe("resolveRetrievalScope", () => {
  it("leaves the search as it is for instructions that do not declare the variable", () => {
    expect(
      resolveRetrievalScope("Answer about {{region}}.", {
        variables: { retrieval_scope: "area:one" },
      }),
    ).toBeUndefined()
  })

  it("uses the session's value", () => {
    expect(
      resolveRetrievalScope(SCOPED_INSTRUCTIONS, { variables: { retrieval_scope: "area:one" } }),
    ).toBe("area:one")
  })

  it("falls back to the defaults the prompt shows, as a public session does", () => {
    expect(
      resolveRetrievalScope(SCOPED_INSTRUCTIONS, {
        variables: {},
        variableDefaults: { retrieval_scope: "area:two" },
      }),
    ).toBe("area:two")
  })

  it("prefers the session's value over the default", () => {
    expect(
      resolveRetrievalScope(SCOPED_INSTRUCTIONS, {
        variables: { retrieval_scope: "area:one" },
        variableDefaults: { retrieval_scope: "area:two" },
      }),
    ).toBe("area:one")
  })

  it("is null without a value, so the search finds nothing", () => {
    expect(resolveRetrievalScope(SCOPED_INSTRUCTIONS, { variables: null })).toBeNull()
  })
})

describe("resolveSubAgentRetrievalScope", () => {
  it("keeps the usual search of a sub-agent that does not declare the variable", () => {
    expect(resolveSubAgentRetrievalScope("Answer delegated questions.", "area:one")).toBeUndefined()
  })

  it("narrows a sub-agent that declares the variable to its parent's scope", () => {
    expect(resolveSubAgentRetrievalScope(SCOPED_INSTRUCTIONS, "area:one")).toBe("area:one")
  })

  it("finds nothing for a sub-agent that declares the variable under an unscoped parent", () => {
    expect(resolveSubAgentRetrievalScope(SCOPED_INSTRUCTIONS, undefined)).toBeNull()
    expect(resolveSubAgentRetrievalScope(SCOPED_INSTRUCTIONS, null)).toBeNull()
  })
})
