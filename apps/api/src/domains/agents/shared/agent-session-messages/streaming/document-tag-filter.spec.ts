import { DocumentsRagMode } from "@bayes-platform/api-contracts"
import {
  resolveDocumentTagFilter,
  resolveSubAgentDocumentTagFilter,
  subAgentPromptValues,
} from "./document-tag-filter"

const TAG_IDS = ["7c1f3f2e-1a41-4a3b-9d1c-1f9d5d0e8a01", "7c1f3f2e-1a41-4a3b-9d1c-1f9d5d0e8a02"]
const SCOPED = { documentsRagMode: DocumentsRagMode.Tags, documentTagFilter: { tagIds: TAG_IDS } }
const UNSCOPED = { documentsRagMode: DocumentsRagMode.Tags, documentTagFilter: null }

describe("resolveDocumentTagFilter", () => {
  it("leaves the search as it is for an agent without a document tag filter", () => {
    expect(
      resolveDocumentTagFilter(UNSCOPED, { variables: { document_tag_filter: "Europe" } }),
    ).toBeUndefined()
  })

  it("uses the session's value of the scope's variable", () => {
    expect(
      resolveDocumentTagFilter(SCOPED, { variables: { document_tag_filter: "Europe" } }),
    ).toEqual({
      value: "Europe",
      tagIds: TAG_IDS,
    })
  })

  it("falls back to the defaults the session re-reads, as a public session does", () => {
    expect(
      resolveDocumentTagFilter(SCOPED, {
        variables: {},
        variableDefaults: { document_tag_filter: "Americas" },
      }),
    ).toEqual({ value: "Americas", tagIds: TAG_IDS })
  })

  it("prefers the session's value over the default", () => {
    expect(
      resolveDocumentTagFilter(SCOPED, {
        variables: { document_tag_filter: "Europe" },
        variableDefaults: { document_tag_filter: "Americas" },
      })?.value,
    ).toBe("Europe")
  })

  it("has no value when neither the session nor the defaults hold one, or only blanks", () => {
    expect(resolveDocumentTagFilter(SCOPED, { variables: null })?.value).toBeNull()
    expect(
      resolveDocumentTagFilter(SCOPED, {
        variables: { document_tag_filter: "  " },
        variableDefaults: {},
      })?.value,
    ).toBeNull()
  })

  it("leaves the search as it is outside the 'tags' mode", () => {
    expect(
      resolveDocumentTagFilter(
        { ...SCOPED, documentsRagMode: DocumentsRagMode.All },
        { variables: { document_tag_filter: "Europe" } },
      ),
    ).toBeUndefined()
  })

  it("ignores a value set under another variable", () => {
    expect(resolveDocumentTagFilter(SCOPED, { variables: { region: "Europe" } })?.value).toBeNull()
  })
})

describe("resolveSubAgentDocumentTagFilter", () => {
  const parentScope = { value: "Europe", tagIds: ["parent-tag"] }

  it("keeps the usual search of a sub-agent without a scope of its own", () => {
    expect(resolveSubAgentDocumentTagFilter(UNSCOPED, parentScope)).toBeUndefined()
  })

  it("keeps the usual search of a sub-agent outside the 'tags' mode", () => {
    expect(
      resolveSubAgentDocumentTagFilter(
        { ...SCOPED, documentsRagMode: DocumentsRagMode.All },
        parentScope,
      ),
    ).toBeUndefined()
  })

  it("searches the parent's pick among the sub-agent's own tags", () => {
    expect(resolveSubAgentDocumentTagFilter(SCOPED, parentScope)).toEqual({
      value: "Europe",
      tagIds: TAG_IDS,
    })
  })

  it("finds nothing when the parent picked no scope", () => {
    expect(resolveSubAgentDocumentTagFilter(SCOPED, undefined)).toEqual({
      value: null,
      tagIds: TAG_IDS,
    })
  })
})

describe("subAgentPromptValues", () => {
  it("fills the sub-agent's scope variable with the pick", () => {
    expect(subAgentPromptValues({ value: "Europe", tagIds: TAG_IDS })).toEqual({
      document_tag_filter: "Europe",
    })
  })

  it("fills nothing without a scope or a pick", () => {
    expect(subAgentPromptValues(undefined)).toBeNull()
    expect(subAgentPromptValues({ value: null, tagIds: TAG_IDS })).toBeNull()
  })
})

describe("resolveDocumentTagFilter with the scope's own default", () => {
  const withDefault = {
    documentsRagMode: DocumentsRagMode.Tags,
    documentTagFilter: { tagIds: TAG_IDS, defaultValue: "Europe" },
  }

  it("takes the scope's default when the session and the variable defaults have no value", () => {
    expect(resolveDocumentTagFilter(withDefault, { variables: null })?.value).toBe("Europe")
  })

  it("prefers the session's value and the variable defaults over the scope's default", () => {
    expect(
      resolveDocumentTagFilter(withDefault, { variables: { document_tag_filter: "Americas" } })
        ?.value,
    ).toBe("Americas")
    expect(
      resolveDocumentTagFilter(withDefault, { variableDefaults: { document_tag_filter: "Africa" } })
        ?.value,
    ).toBe("Africa")
  })
})
