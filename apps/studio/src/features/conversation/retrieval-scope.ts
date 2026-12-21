import type { DocumentTagOutputDto } from "@bayes-platform/studio-contracts"

/**
 * The prompt variable an agent's instructions declare to narrow its document search for each
 * conversation, as the API names it (`RETRIEVAL_SCOPE_VARIABLE` of `apps/api`).
 */
export const RETRIEVAL_SCOPE_VARIABLE = "retrieval_scope"

/** The start of the name of a document tag that a conversation can be scoped to. */
const SCOPE_TAG_PREFIX = "scope:"

/**
 * A scope the API accepts (`RETRIEVAL_SCOPE_PATTERN` of `apps/api`, which this app cannot
 * import): any other value finds no document, so it is never offered.
 */
const RETRIEVAL_SCOPE_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,95}$/

/**
 * The scopes a conversation can choose among a workspace's document tags, by name: each tag
 * named `scope:<value>` gives the value. The API finds no document for a name two tags share,
 * nor for a tag the agent already searches by (`corpusTagIds`), so neither is offered.
 */
export function retrievalScopesOf(
  tags: DocumentTagOutputDto[],
  corpusTagIds: readonly string[],
): string[] {
  const tagCountByName = new Map<string, number>()
  for (const tag of tags) tagCountByName.set(tag.name, (tagCountByName.get(tag.name) ?? 0) + 1)
  return tags
    .filter(
      (tag) =>
        tag.name.startsWith(SCOPE_TAG_PREFIX) &&
        tagCountByName.get(tag.name) === 1 &&
        !corpusTagIds.includes(tag.id),
    )
    .map((tag) => tag.name.slice(SCOPE_TAG_PREFIX.length))
    .filter((scope) => RETRIEVAL_SCOPE_PATTERN.test(scope))
    .sort((first, second) => first.localeCompare(second))
}
