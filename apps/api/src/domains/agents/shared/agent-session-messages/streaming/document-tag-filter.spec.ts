import { DocumentsRagMode } from "@bayes-platform/api-contracts"
import {
  resolveDocumentTagFilter,
  resolveSubAgentDocumentTagFilter,
  subAgentPromptValues,
} from "./document-tag-filter"

const EUROPE = "7c1f3f2e-1a41-4a3b-9d1c-1f9d5d0e8a01"
const AMERICAS = "7c1f3f2e-1a41-4a3b-9d1c-1f9d5d0e8a02"
const OTHER = "7c1f3f2e-1a41-4a3b-9d1c-1f9d5d0e8a09"
const TAG_IDS = [EUROPE, AMERICAS]
const AGENT_TAGS = [
  { id: EUROPE, name: "Europe" },
  { id: AMERICAS, name: "Americas" },
  { id: OTHER, name: "Other" },
]
const FILTERED = { documentsRagMode: DocumentsRagMode.Tags, documentTagFilter: { tagIds: TAG_IDS } }
const UNFILTERED = { documentsRagMode: DocumentsRagMode.Tags, documentTagFilter: null }

describe("resolveDocumentTagFilter", () => {
  it("leaves the search as it is for an agent without a document tag filter", () => {
    expect(
      resolveDocumentTagFilter(
        UNFILTERED,
        { variables: { document_tag_filter: EUROPE } },
        AGENT_TAGS,
      ),
    ).toBeUndefined()
  })

  it("uses the tag the session stored, with its current name", () => {
    expect(
      resolveDocumentTagFilter(
        FILTERED,
        { variables: { document_tag_filter: EUROPE } },
        AGENT_TAGS,
      ),
    ).toEqual({ tagId: EUROPE, tagName: "Europe", tagIds: TAG_IDS })
  })

  it("follows a tag that was renamed: the session holds its id", () => {
    const renamed = [{ id: EUROPE, name: "Europe and Central Asia" }]
    expect(
      resolveDocumentTagFilter(FILTERED, { variables: { document_tag_filter: EUROPE } }, renamed)
        ?.tagName,
    ).toBe("Europe and Central Asia")
  })

  it("ignores the defaults the session re-reads: only the filter has a default", () => {
    expect(
      resolveDocumentTagFilter(
        FILTERED,
        { variables: {}, variableDefaults: { document_tag_filter: AMERICAS } },
        AGENT_TAGS,
      ),
    ).toEqual({ tagId: null, tagName: null, tagIds: TAG_IDS })
  })

  it("has no tag when the session holds none, or only blanks", () => {
    expect(resolveDocumentTagFilter(FILTERED, { variables: null }, AGENT_TAGS)?.tagId).toBeNull()
    expect(
      resolveDocumentTagFilter(FILTERED, { variables: { document_tag_filter: "  " } }, AGENT_TAGS)
        ?.tagId,
    ).toBeNull()
  })

  it("keeps a tag the filter no longer offers, without a name: the search refuses it", () => {
    expect(
      resolveDocumentTagFilter(FILTERED, { variables: { document_tag_filter: OTHER } }, AGENT_TAGS),
    ).toEqual({ tagId: OTHER, tagName: null, tagIds: TAG_IDS })
  })

  it("has no name for a tag the agent no longer has", () => {
    expect(
      resolveDocumentTagFilter(FILTERED, { variables: { document_tag_filter: EUROPE } }, [])
        ?.tagName,
    ).toBeNull()
  })

  it("leaves the search as it is outside the 'tags' mode", () => {
    expect(
      resolveDocumentTagFilter(
        { ...FILTERED, documentsRagMode: DocumentsRagMode.All },
        { variables: { document_tag_filter: EUROPE } },
        AGENT_TAGS,
      ),
    ).toBeUndefined()
  })

  it("ignores a value set under another variable", () => {
    expect(
      resolveDocumentTagFilter(FILTERED, { variables: { region: EUROPE } }, AGENT_TAGS)?.tagId,
    ).toBeNull()
  })
})

describe("resolveDocumentTagFilter with the filter's own default", () => {
  const withDefault = {
    documentsRagMode: DocumentsRagMode.Tags,
    documentTagFilter: { tagIds: TAG_IDS, defaultTagId: EUROPE },
  }

  it("takes the filter's default when the session has no tag", () => {
    expect(resolveDocumentTagFilter(withDefault, { variables: null }, AGENT_TAGS)).toEqual({
      tagId: EUROPE,
      tagName: "Europe",
      tagIds: TAG_IDS,
    })
  })

  it("prefers the session's tag over the filter's default", () => {
    expect(
      resolveDocumentTagFilter(
        withDefault,
        { variables: { document_tag_filter: AMERICAS } },
        AGENT_TAGS,
      )?.tagId,
    ).toBe(AMERICAS)
  })
})

describe("resolveSubAgentDocumentTagFilter", () => {
  const parentFilter = { tagId: EUROPE, tagName: "Europe", tagIds: [EUROPE, OTHER] }
  const withDefault = {
    documentsRagMode: DocumentsRagMode.Tags,
    documentTagFilter: { tagIds: TAG_IDS, defaultTagId: AMERICAS },
  }

  it("keeps the usual search of a sub-agent without a filter of its own", () => {
    expect(resolveSubAgentDocumentTagFilter(UNFILTERED, parentFilter, AGENT_TAGS)).toBeUndefined()
  })

  it("keeps the usual search of a sub-agent outside the 'tags' mode", () => {
    expect(
      resolveSubAgentDocumentTagFilter(
        { ...FILTERED, documentsRagMode: DocumentsRagMode.All },
        parentFilter,
        AGENT_TAGS,
      ),
    ).toBeUndefined()
  })

  it("searches the parent's tag among the sub-agent's own tags", () => {
    expect(resolveSubAgentDocumentTagFilter(FILTERED, parentFilter, AGENT_TAGS)).toEqual({
      tagId: EUROPE,
      tagName: "Europe",
      tagIds: TAG_IDS,
    })
  })

  it("keeps the parent's tag over its own default, and never widens to it", () => {
    expect(resolveSubAgentDocumentTagFilter(withDefault, parentFilter, AGENT_TAGS)?.tagId).toBe(
      EUROPE,
    )
    // A parent's tag that is not one of the sub-agent's: its search refuses it.
    expect(
      resolveSubAgentDocumentTagFilter(
        withDefault,
        { tagId: OTHER, tagName: "Other", tagIds: [OTHER] },
        AGENT_TAGS,
      ),
    ).toEqual({ tagId: OTHER, tagName: null, tagIds: TAG_IDS })
  })

  it("finds nothing under a parent whose conversation has no tag", () => {
    expect(
      resolveSubAgentDocumentTagFilter(
        withDefault,
        { tagId: null, tagName: null, tagIds: [EUROPE] },
        AGENT_TAGS,
      )?.tagId,
    ).toBeNull()
  })

  it("takes its own default under a parent that has no filter", () => {
    expect(resolveSubAgentDocumentTagFilter(withDefault, undefined, AGENT_TAGS)).toEqual({
      tagId: AMERICAS,
      tagName: "Americas",
      tagIds: TAG_IDS,
    })
    expect(resolveSubAgentDocumentTagFilter(FILTERED, undefined, AGENT_TAGS)?.tagId).toBeNull()
  })
})

describe("subAgentPromptValues", () => {
  it("fills the sub-agent's filter variable with the name of the tag", () => {
    expect(
      subAgentPromptValues(
        { variables: null },
        { tagId: EUROPE, tagName: "Europe", tagIds: TAG_IDS },
      ),
    ).toEqual({ document_tag_filter: "Europe" })
  })

  it("fills the sub-agent's own variables with the defaults of its settings", () => {
    expect(
      subAgentPromptValues({ variables: { audience: "teams", blank: "  " } }, undefined),
    ).toEqual({ audience: "teams" })
  })

  it("shows no tag when the conversation has none, whatever the settings' defaults", () => {
    expect(
      subAgentPromptValues(
        { variables: { document_tag_filter: "Europe" } },
        { tagId: null, tagName: null, tagIds: TAG_IDS },
      ),
    ).toEqual({ document_tag_filter: "" })
  })
})
