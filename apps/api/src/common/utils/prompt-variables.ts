import {
  DOCUMENT_TAG_FILTER_VARIABLE,
  extractPromptVariables,
  findMissingPromptVariables,
  hasDocumentTagFilter,
  hasPromptVariableValue,
  PROMPT_VARIABLE_PLACEHOLDER,
} from "@bayes-platform/api-contracts"
import { BadRequestException } from "@nestjs/common"

/**
 * The {{variables}} an agent declares in its instructions.
 *
 * The parse (which variables a prompt declares) lives in the shared
 * `@bayes-platform/api-contracts` package, so the API and the studio UI agree on
 * it. This module keeps the session-side resolution: substituting the declared
 * variables with their resolved values and refusing a session or a turn that is
 * missing one.
 */

export { extractPromptVariables, findMissingPromptVariables }

/** What a session's variables are read from: the instructions and the document tag filter. */
type SessionVariableSettings = {
  instructions: string
  documentsRagMode?: string
  documentTagFilter?: { tagIds: string[]; defaultTagId?: string | null } | null
}

/** The document tag filter of the settings, which the 'tags' mode alone has. */
function documentTagFilterOf(
  settings: SessionVariableSettings,
): NonNullable<SessionVariableSettings["documentTagFilter"]> | null {
  return hasDocumentTagFilter(settings) ? (settings.documentTagFilter ?? null) : null
}

/**
 * The names of the variables the instructions declare, without the filter's variable when the
 * settings have a document tag filter: that one holds a tag id, and follows its own rules.
 */
function declaredPromptVariables(settings: SessionVariableSettings): string[] {
  const declared = extractPromptVariables(settings.instructions)
  if (!documentTagFilterOf(settings)) return declared
  return declared.filter((name) => name !== DOCUMENT_TAG_FILTER_VARIABLE)
}

/**
 * The tag a conversation asks to search within: the one it picked, else the filter's default.
 * Null when it has neither. The settings' `variables` give this variable no default: the filter's
 * default tag is the only one.
 */
export function requestedDocumentTagId(
  filter: { defaultTagId?: string | null },
  picked: string | null | undefined,
): string | null {
  return hasPromptVariableValue(picked) ? picked.trim() : (filter.defaultTagId ?? null)
}

/**
 * The tag a conversation searches within, among the filter's tags. Null when it asks for none,
 * or for a tag the filter does not offer: such a pick never falls back to the default, which is
 * another tag.
 */
function pickDocumentTagId(
  filter: { tagIds: string[]; defaultTagId?: string | null },
  picked: string | null | undefined,
): string | null {
  const tagId = requestedDocumentTagId(filter, picked)
  return tagId && filter.tagIds.includes(tagId) ? tagId : null
}

/**
 * The values a session stores for its declared variables: the caller's values
 * over the settings defaults — a blank caller value is missing, so the
 * default is what gets stored — restricted to the declared names (values for
 * undeclared variables are dropped). Null when the instructions declare
 * nothing.
 */
export function pickDeclaredPromptVariables(
  declared: string[],
  values?: Record<string, string> | null,
  defaults?: Record<string, string> | null,
): Record<string, string> | null {
  if (declared.length === 0) return null
  const stored: Record<string, string> = {}
  for (const name of declared) {
    const callerValue = values?.[name]
    const value = hasPromptVariableValue(callerValue) ? callerValue : defaults?.[name]
    if (hasPromptVariableValue(value)) stored[name] = value
  }
  return stored
}

/**
 * Substitutes the `{{variables}}` of the instructions with their resolved
 * values. An unresolved placeholder becomes an empty string, so no raw
 * placeholder ever reaches the model.
 */
export function substitutePromptVariables(
  instructions: string,
  resolved?: Record<string, string> | null,
): string {
  return instructions.replace(
    PROMPT_VARIABLE_PLACEHOLDER,
    (_, name: string) => resolved?.[name] ?? "",
  )
}

/**
 * The variables a session starts with: every variable the settings'
 * instructions declare must have a value — the caller's over the settings'
 * defaults — and the variable of the document tag filter must hold one of the
 * filter's tags, the caller's or the filter's default, or the session is refused
 * (400 MISSING_PROMPT_VARIABLES).
 * Returns the values to store on the session, the picked tag's id among them,
 * `null` when the settings declare nothing.
 */
export function resolveSessionStartPromptVariables(
  agentSettings: SessionVariableSettings & { variables?: Record<string, string> | null },
  callerVariables?: Record<string, string> | null,
): Record<string, string> | null {
  const declared = declaredPromptVariables(agentSettings)
  const missing = findMissingPromptVariables(declared, callerVariables, agentSettings.variables)
  const filter = documentTagFilterOf(agentSettings)
  const tagId = filter
    ? pickDocumentTagId(filter, callerVariables?.[DOCUMENT_TAG_FILTER_VARIABLE])
    : null
  if (filter && !tagId) missing.push(DOCUMENT_TAG_FILTER_VARIABLE)
  if (missing.length > 0) throw missingPromptVariablesException(missing)
  const stored = pickDeclaredPromptVariables(declared, callerVariables, agentSettings.variables)
  // The picked tag is stored with the session: a later change of the default does not move it.
  return tagId ? { ...stored, [DOCUMENT_TAG_FILTER_VARIABLE]: tagId } : stored
}

/**
 * The prompt-variable part of a session: the values it stores (the session
 * row, or the proxy of a public session) and, for public sessions, the defaults
 * it re-reads at turn time.
 */
export type PromptVariableSession = {
  /** Values resolved at session creation (see {@link pickDeclaredPromptVariables}). */
  variables?: Record<string, string> | null
  /** Defaults re-read at turn time: the current published settings of a public session. */
  variableDefaults?: Record<string, string> | null
}

/**
 * A turn whose agent declares variables the session cannot resolve. The stream
 * surfaces it as an error event carrying this message.
 */
export class MissingPromptVariablesError extends Error {
  constructor(public readonly missing: string[]) {
    super(`Missing prompt variables: ${missing.join(", ")}`)
    this.name = "MissingPromptVariablesError"
  }
}

/**
 * The agent settings to build the next prompt from: the instructions with
 * their declared {{variables}} substituted.
 *
 * A declared variable resolves to the session's stored value when it has one,
 * else to the session's defaults — which is what forces a value into a variable
 * the agent declared after the session was created. A variable with neither
 * refuses the turn with a {@link MissingPromptVariablesError}.
 *
 * The variable of a document tag filter never refuses a turn: a conversation
 * that started before its agent had a filter keeps answering, and its search
 * finds no document (document-tag-filter.ts). The instructions show the picked
 * tag by `documentTagName`, its current name, and as nothing without one.
 */
export function resolveSessionPromptVariables<T extends SessionVariableSettings>(
  agentSettings: T,
  session: PromptVariableSession,
  documentTagName?: string | null,
): T {
  const declared = declaredPromptVariables(agentSettings)
  const hasFilter = documentTagFilterOf(agentSettings) !== null
  if (declared.length === 0 && !hasFilter) return agentSettings
  const missing = findMissingPromptVariables(declared, session.variables, session.variableDefaults)
  if (missing.length > 0) throw new MissingPromptVariablesError(missing)
  const resolved: Record<string, string> = { ...session.variableDefaults }
  for (const [name, value] of Object.entries(session.variables ?? {})) resolved[name] = value
  // The session stores the tag's id: the model reads its name.
  if (hasFilter) resolved[DOCUMENT_TAG_FILTER_VARIABLE] = documentTagName ?? ""
  return {
    ...agentSettings,
    instructions: substitutePromptVariables(agentSettings.instructions, resolved),
  }
}

/**
 * The caller's variables with the tag a conversation picked for the document tag filter: the
 * Desk and Evaluation send the tag's id on its own, and it is stored as the value of the filter's
 * variable. Unchanged when there is no pick or no filter.
 */
export function withDocumentTagFilter(
  settings: { documentsRagMode?: string; documentTagFilter?: unknown },
  variables: Record<string, string> | null | undefined,
  documentTagId: string | undefined,
): Record<string, string> | undefined {
  if (!hasDocumentTagFilter(settings) || !documentTagId?.trim()) return variables ?? undefined
  return { ...variables, [DOCUMENT_TAG_FILTER_VARIABLE]: documentTagId.trim() }
}

/**
 * The 400 of a session creation refused because the agent's instructions
 * declare variables the caller could not supply: no caller value and no
 * settings default for at least one of them. `code` and `missing` make the
 * error machine-readable.
 */
export function missingPromptVariablesException(missing: string[]): BadRequestException {
  return new BadRequestException({
    statusCode: 400,
    message: `Missing prompt variables: ${missing.join(", ")}`,
    error: "Bad Request",
    code: "MISSING_PROMPT_VARIABLES",
    missing,
  })
}
