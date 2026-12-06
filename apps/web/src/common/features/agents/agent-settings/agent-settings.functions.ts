import type { AgentSessionMessage } from "@/common/features/agents/agent-sessions/shared/agent-session-messages/agent-session-messages.models"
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

/**
 * Revision the playground runs new messages with: the user's explicit pick, else the draft, else
 * the newest saved version, which the production version may be older than. Defaulting to the
 * draft is the point of the feature — a draft exists to be tested, and requiring a publish to try
 * it defeats it.
 *
 * A pick that is no longer in the list (archived or published elsewhere since it was made) is
 * treated as no pick at all, so the UI never offers a revision the API would reject.
 *
 * `undefined` means the history is not loaded yet. Callers must send no revision at all in that
 * case; the API applies the same draft-first default server-side.
 */
export function resolveEffectiveRevision({
  versions,
  chosenRevision,
}: {
  versions: AgentSettings[]
  chosenRevision: number | undefined
}): number | undefined {
  if (chosenRevision !== undefined && findVersion(versions, chosenRevision)) return chosenRevision
  return (findDraftVersion(versions) ?? findLatestSavedVersion(versions))?.revision
}

/**
 * Revision to label a message with: the one recorded on it, whether by the API or, on the
 * optimistic assistant message, by the client that sent the request.
 *
 * A streamed message can still have none — the playground sends no revision while the settings
 * history is loading — so it falls back to `fallbackRevision`, the version the playground is set
 * to, which is what the server defaulted to as well.
 *
 * A persisted message with no revision must NOT fall back: labelling an old message with the
 * running revision would claim it is the current version. Returns `undefined` instead, so the
 * caller hides the badge rather than showing a wrong number.
 */
export function resolveMessageRevision(
  message: AgentSessionMessage,
  fallbackRevision: number | undefined,
): number | undefined {
  if (message.agentRevision !== undefined) return message.agentRevision
  const isPersisted = message.createdAt !== undefined
  return isPersisted ? undefined : fallbackRevision
}
