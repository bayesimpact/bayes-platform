/** The document tag filter of a search: the id of the picked tag, and the tags it may pick. */
export type DocumentTagFilterInput = { tagId: string | null; tagIds: string[] }

/**
 * Why a filtered search cannot run: the conversation has no tag (`missing`), or its tag is not
 * one the filter offers, or no longer one of the agent's document tags (`unknown`).
 */
export type DocumentTagFilterRejection = "missing" | "unknown"

/**
 * Why a search with this filter cannot run, `null` when it can. The picked tag must be one of the
 * filter's tags and one of the agent's document tags: a filter never searches a tag the agent
 * does not, and the search never runs unfiltered.
 */
export function documentTagFilterRejection(
  documentTagFilter: DocumentTagFilterInput,
  agentDocumentTagIds: string[],
): DocumentTagFilterRejection | null {
  const { tagId, tagIds } = documentTagFilter
  if (!tagId) return "missing"
  if (!tagIds.includes(tagId) || !agentDocumentTagIds.includes(tagId)) return "unknown"
  return null
}
