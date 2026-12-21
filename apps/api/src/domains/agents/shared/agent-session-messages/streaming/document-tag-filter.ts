import {
  DOCUMENT_TAG_FILTER_VARIABLE,
  hasDocumentTagFilter,
  hasPromptVariableValue,
} from "@bayes-platform/api-contracts"
import type { PromptVariableSession } from "@/common/utils/prompt-variables"
import type { AgentSettings } from "@/domains/agents/settings/agent-settings.entity"

/**
 * The document tag filter of a turn: the tag name the conversation picked, `null` when it has none,
 * and the tags the agent lets a conversation pick from. The search then keeps only the documents
 * that carry the picked tag, and finds nothing when the name is missing or matches none of them.
 */
export type TurnDocumentTagFilter = {
  value: string | null
  tagIds: string[]
}

type ScopedSettings = Pick<AgentSettings, "documentTagFilter" | "documentsRagMode">

/**
 * The document tag filter of a turn, `undefined` when the agent has none, or is not in the 'tags'
 * mode: its search is then its usual one. The value is the session's value of the scope's
 * variable, else the defaults the session re-reads (the published settings of a public session,
 * the version's in an evaluation run), else the scope's own default, as the prompt variables
 * resolve.
 */
export function resolveDocumentTagFilter(
  agentSettings: ScopedSettings,
  session: PromptVariableSession,
): TurnDocumentTagFilter | undefined {
  const scope = agentSettings.documentTagFilter
  if (!scope || !hasDocumentTagFilter(agentSettings)) return undefined
  const value = [
    session.variables?.[DOCUMENT_TAG_FILTER_VARIABLE],
    session.variableDefaults?.[DOCUMENT_TAG_FILTER_VARIABLE],
    scope.defaultValue,
  ].find(hasPromptVariableValue)
  return { value: value?.trim() ?? null, tagIds: scope.tagIds }
}

/**
 * The document tag filter of a sub-agent. A sub-agent without a scope of its own keeps its usual
 * search, whatever its parent's. One with a scope searches within the tag name its parent
 * conversation picked, among its own tags, and finds nothing when the parent picked none.
 */
export function resolveSubAgentDocumentTagFilter(
  childSettings: ScopedSettings,
  parentScope: TurnDocumentTagFilter | undefined,
): TurnDocumentTagFilter | undefined {
  const scope = childSettings.documentTagFilter
  if (!scope || !hasDocumentTagFilter(childSettings)) return undefined
  return { value: parentScope?.value ?? null, tagIds: scope.tagIds }
}

/**
 * The values the sub-agent's own `{{variables}}` take: its scope's variable holds the picked
 * name, so instructions that show it read the same scope its search uses.
 */
export function subAgentPromptValues(
  childScope: TurnDocumentTagFilter | undefined,
): Record<string, string> | null {
  if (!childScope?.value) return null
  return { [DOCUMENT_TAG_FILTER_VARIABLE]: childScope.value }
}
