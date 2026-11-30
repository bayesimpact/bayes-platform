import { hasOwnKey } from "@bayes-platform/frontend-lib"
import type { AgentVersionOutputDto } from "@bayes-platform/studio-contracts"
import { useState } from "react"
import { extractPromptVariables } from "@/lib/prompt-variables"
import type { PromptVariableField } from "../components/PromptVariablesFields"

/** The default of a variable in a version's settings, or `null` when it has none. */
function defaultOf(version: AgentVersionOutputDto, name: string): string | null {
  const defaults = version.variables ?? {}
  const value = hasOwnKey(defaults, name) ? defaults[name] : undefined
  return value?.trim() ? value : null
}

/**
 * The variables a playground conversation starts with: the fields of those the version declares,
 * what the person typed in them, and the values to send, the non-blank ones only.
 */
export function usePromptVariables(version: AgentVersionOutputDto | null, isAsked: boolean) {
  const [typed, setTyped] = useState<ReadonlyMap<string, string>>(new Map())
  const [hasTriedToSend, setHasTriedToSend] = useState(false)
  const names = isAsked && version ? extractPromptVariables(version.instructions) : []
  const fields: PromptVariableField[] = names.map((name) => {
    const value = typed.get(name) ?? ""
    const defaultValue = version ? defaultOf(version, name) : null
    return {
      name,
      value,
      defaultValue,
      isMissing: hasTriedToSend && !value.trim() && defaultValue === null,
    }
  })
  return {
    fields,
    /** Whether a variable has neither a value nor a default: the API would refuse the conversation. */
    hasMissingValue: fields.some((field) => !field.value.trim() && field.defaultValue === null),
    values: Object.fromEntries(
      fields.flatMap((field) => (field.value.trim() ? [[field.name, field.value.trim()]] : [])),
    ),
    setValue: (name: string, value: string) =>
      setTyped((current) => new Map(current).set(name, value)),
    markTriedToSend: () => setHasTriedToSend(true),
  }
}
