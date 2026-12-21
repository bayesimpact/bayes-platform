import { extractPromptVariables, type PromptVariableSession } from "@/common/utils/prompt-variables"

/** The prompt variable an agent declares to narrow its document search for each conversation. */
export const RETRIEVAL_SCOPE_VARIABLE = "retrieval_scope"

/**
 * The retrieval scope of a turn: `undefined` when the instructions do not declare
 * `{{retrieval_scope}}`, so the search is the agent's usual one; else the value the prompt shows,
 * resolved as `resolveSessionPromptVariables` does (the session's value, else its defaults), or
 * `null` when there is none, which makes the search return nothing.
 *
 * Reads the declaration from the instructions before substitution: never from the rendered
 * prompt or a user turn.
 */
export function resolveRetrievalScope(
  instructions: string,
  session: PromptVariableSession,
): string | null | undefined {
  if (!extractPromptVariables(instructions).includes(RETRIEVAL_SCOPE_VARIABLE)) return undefined
  return (
    session.variables?.[RETRIEVAL_SCOPE_VARIABLE] ??
    session.variableDefaults?.[RETRIEVAL_SCOPE_VARIABLE] ??
    null
  )
}

/**
 * The retrieval scope of a sub-agent. A sub-agent that does not declare `{{retrieval_scope}}`
 * keeps its usual search, whatever its parent's scope. One that declares it searches within the
 * parent conversation's scope, and finds nothing when the parent has none.
 */
export function resolveSubAgentRetrievalScope(
  childInstructions: string,
  parentRetrievalScope: string | null | undefined,
): string | null | undefined {
  if (!extractPromptVariables(childInstructions).includes(RETRIEVAL_SCOPE_VARIABLE))
    return undefined
  return parentRetrievalScope ?? null
}
