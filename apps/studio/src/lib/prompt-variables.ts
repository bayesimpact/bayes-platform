/** A `{{variable}}` placeholder declared in an agent's instructions. */
const PROMPT_VARIABLE_PLACEHOLDER = /\{\{([A-Za-z0-9_-]+)\}\}/g

/**
 * The names of the variables an agent's instructions declare, in the order they first appear,
 * without duplicates. The API parses them the same way before each model call
 * (`extractPromptVariables` of `packages/api-contracts`, which this app cannot import): both
 * must agree on which variables a prompt declares.
 */
export function extractPromptVariables(instructions: string): string[] {
  const declared = new Set<string>()
  for (const match of instructions.matchAll(PROMPT_VARIABLE_PLACEHOLDER)) {
    if (match[1]) declared.add(match[1])
  }
  return [...declared]
}
