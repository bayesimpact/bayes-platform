import type { AgentSettings } from "@/common/features/agents/agent-settings/agent-settings.models"

/** Settings fields that are versioned by the backend (one revision per change). */
export const agentSettingsDiffKeys = [
  "instructions",
  "greetingMessage",
  "greetingMessagesByLocale",
  "model",
  "providerOptions",
  "documentsRagMode",
  "outputJsonSchema",
  "fillFormEnabled",
  "priorityCallsEnabled",
  "variables",
  "embeddingModel",
  "followUpSuggestionsEnabled",
  "followUpSuggestionsInstructions",
  "followUpSuggestionsMax",
] as const

export type AgentSettingsDiffKey = (typeof agentSettingsDiffKeys)[number]

/** The file name drives @pierre/diffs syntax highlighting (md for prose, json for the schema). */
export const agentSettingsDiffFileNames: Record<AgentSettingsDiffKey, string> = {
  instructions: "instructions.md",
  greetingMessage: "greeting-message.md",
  greetingMessagesByLocale: "greeting-messages-by-locale.json",
  model: "model.txt",
  providerOptions: "model-options.json",
  documentsRagMode: "documents-rag-mode.txt",
  outputJsonSchema: "output-json-schema.json",
  fillFormEnabled: "fill-form-enabled.txt",
  priorityCallsEnabled: "priority-calls-enabled.txt",
  variables: "prompt-variables.json",
  embeddingModel: "embedding-model.txt",
  followUpSuggestionsEnabled: "follow-up-suggestions-enabled.txt",
  followUpSuggestionsInstructions: "follow-up-suggestions-instructions.md",
  followUpSuggestionsMax: "follow-up-suggestions-max.txt",
}

export const agentSettingsDiffLabelKeys: Record<AgentSettingsDiffKey, string> = {
  instructions: "agentSettings:props.instructions",
  greetingMessage: "agentSettings:props.greeting",
  greetingMessagesByLocale: "agentSettings:props.greetingByLocale",
  model: "agentSettings:props.model",
  providerOptions: "agentSettings:props.modelOptions",
  documentsRagMode: "agentSettings:props.documentsRagMode",
  outputJsonSchema: "agentSettings:props.outputJsonSchema",
  fillFormEnabled: "agentSettings:props.fillFormEnabled",
  priorityCallsEnabled: "agentSettings:props.priorityCallsEnabled",
  variables: "agentSettings:props.promptVariables",
  embeddingModel: "agentSettings:props.embeddingModel",
  followUpSuggestionsEnabled: "agentSettings:props.followUpSuggestionsEnabled",
  followUpSuggestionsInstructions: "agentSettings:props.followUpSuggestionsInstructions",
  followUpSuggestionsMax: "agentSettings:props.followUpSuggestionsMax",
}

export function serializeAgentSettingsField(
  agent: AgentSettings,
  key: AgentSettingsDiffKey,
): string {
  const value = agent[key]
  if (value === undefined || value === null) return ""
  if (
    key === "outputJsonSchema" ||
    key === "providerOptions" ||
    key === "variables" ||
    key === "greetingMessagesByLocale"
  )
    return JSON.stringify(value, null, 2)
  return String(value)
}

export function listChangedAgentSettingsFields(
  before: AgentSettings,
  after: AgentSettings,
): AgentSettingsDiffKey[] {
  return agentSettingsDiffKeys.filter(
    (key) => serializeAgentSettingsField(before, key) !== serializeAgentSettingsField(after, key),
  )
}

/**
 * The production revision: the saved revision every live channel runs with. The agent's managers
 * choose it, so it is not always the newest saved one. `undefined` while nothing was ever saved.
 */
export function findProductionVersion(versions: AgentSettings[]): AgentSettings | undefined {
  return versions.find((version) => version.isProduction)
}

/**
 * The newest saved revision. It is newer than the production revision when the managers keep an
 * older one live. `versions` is ordered by revision descending, as the history endpoint returns it.
 */
export function findLatestSavedVersion(versions: AgentSettings[]): AgentSettings | undefined {
  return versions.find((version) => !version.isDraft)
}

/** The version carrying `revision`, when the history list is loaded and contains it. */
export function findVersion(
  versions: AgentSettings[],
  revision: number,
): AgentSettings | undefined {
  return versions.find((version) => version.revision === revision)
}

/** The unpublished revision, when the agent has one. There is at most one per agent. */
export function findDraftVersion(versions: AgentSettings[]): AgentSettings | undefined {
  return versions.find((version) => version.isDraft)
}
