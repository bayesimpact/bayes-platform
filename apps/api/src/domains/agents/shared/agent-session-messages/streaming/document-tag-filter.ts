import {
  DOCUMENT_TAG_FILTER_VARIABLE,
  hasDocumentTagFilter,
  hasPromptVariableValue,
} from "@bayes-platform/api-contracts"
import { type PromptVariableSession, requestedDocumentTagId } from "@/common/utils/prompt-variables"
import type { AgentSettings } from "@/domains/agents/settings/agent-settings.entity"

/**
 * The document tag filter of a turn: the id of the tag the conversation picked, `null` when it has
 * none, and the tags the agent lets a conversation pick from. The search then keeps only the
 * documents that carry the picked tag, and finds nothing when the conversation has no tag or one
 * the filter does not offer. `tagName` is the tag's current name, which the instructions show:
 * `null` when the agent no longer has that tag.
 */
export type TurnDocumentTagFilter = {
  tagId: string | null
  tagName: string | null
  tagIds: string[]
}

type FilteredSettings = Pick<AgentSettings, "documentTagFilter" | "documentsRagMode">

/** A document tag of the agent, as a turn reads it. */
type AgentDocumentTag = { id: string; name: string }

function turnDocumentTagFilter(
  filter: NonNullable<AgentSettings["documentTagFilter"]>,
  tagId: string | null,
  agentDocumentTags: AgentDocumentTag[],
): TurnDocumentTagFilter {
  const tag =
    tagId && filter.tagIds.includes(tagId)
      ? agentDocumentTags.find((documentTag) => documentTag.id === tagId)
      : undefined
  return { tagId, tagName: tag?.name ?? null, tagIds: filter.tagIds }
}

/**
 * The document tag filter of a turn, `undefined` when the agent has none, or is not in the 'tags'
 * mode: its search is then its usual one. The tag is the one the session stored when it started,
 * else the filter's own default: a session that started before its agent had a filter takes the
 * default, and finds no document without one.
 */
export function resolveDocumentTagFilter(
  agentSettings: FilteredSettings,
  session: PromptVariableSession,
  agentDocumentTags: AgentDocumentTag[],
): TurnDocumentTagFilter | undefined {
  const filter = agentSettings.documentTagFilter
  if (!filter || !hasDocumentTagFilter(agentSettings)) return undefined
  const tagId = requestedDocumentTagId(filter, session.variables?.[DOCUMENT_TAG_FILTER_VARIABLE])
  return turnDocumentTagFilter(filter, tagId, agentDocumentTags)
}

/**
 * The document tag filter of a sub-agent. A sub-agent without a filter of its own keeps its usual
 * search, whatever its parent's. One with a filter searches within the tag its parent conversation
 * picked, and finds nothing when that tag is not one of its own: it never widens to another tag.
 * Under a parent that has no filter, it searches within its own default tag.
 */
export function resolveSubAgentDocumentTagFilter(
  childSettings: FilteredSettings,
  parentFilter: TurnDocumentTagFilter | undefined,
  childDocumentTags: AgentDocumentTag[],
): TurnDocumentTagFilter | undefined {
  const filter = childSettings.documentTagFilter
  if (!filter || !hasDocumentTagFilter(childSettings)) return undefined
  const tagId = parentFilter ? parentFilter.tagId : (filter.defaultTagId ?? null)
  return turnDocumentTagFilter(filter, tagId, childDocumentTags)
}

/**
 * The values the sub-agent's own `{{variables}}` take: the defaults of its settings, since a
 * sub-agent run has no caller values, and the name of the picked tag for its filter's variable,
 * so instructions that show it read the same tag its search uses.
 */
export function subAgentPromptValues(
  childSettings: Pick<AgentSettings, "variables">,
  childFilter: TurnDocumentTagFilter | undefined,
): Record<string, string> {
  const values: Record<string, string> = {}
  for (const [name, value] of Object.entries(childSettings.variables ?? {})) {
    if (hasPromptVariableValue(value)) values[name] = value
  }
  if (childFilter) values[DOCUMENT_TAG_FILTER_VARIABLE] = childFilter.tagName ?? ""
  return values
}
