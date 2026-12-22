import type { AgentSettings } from "@/domains/agents/settings/agent-settings.entity"

/**
 * Every setting of a revision: the row without the columns that identify it, its agent and its
 * place in the history. A new settings column is part of it without any change here.
 */
export type AgentSettingsFields = Omit<
  AgentSettings,
  | "id"
  | "createdAt"
  | "updatedAt"
  | "deletedAt"
  | "organizationId"
  | "projectId"
  | "agentId"
  | "agent"
  | "customModel"
  | "dictationCustomModel"
  | "readAloudCustomModel"
  | "revision"
  | "revisionName"
  | "revisionDesc"
  | "isDraft"
  | "isArchived"
  | "isProduction"
>

export type AgentSettingsCreateFields = Pick<
  AgentSettings,
  "instructions" | "documentsRagMode" | "model" | "providerOptions"
> &
  Partial<
    Pick<
      AgentSettings,
      | "outputJsonSchema"
      | "greetingMessage"
      | "greetingMessagesByLocale"
      | "fillFormEnabled"
      | "priorityCallsEnabled"
      | "deletedTemperature"
      | "memoryMode"
      | "followUpSuggestionsEnabled"
      | "followUpSuggestionsInstructions"
      | "followUpSuggestionsMax"
      | "variables"
      | "documentTagFilter"
      | "embeddingModel"
      | "customModelId"
      | VoiceFieldKey
    >
  >

export type AgentSettingsUpdateFields = Partial<
  Pick<
    AgentSettings,
    | "instructions"
    | "greetingMessage"
    | "greetingMessagesByLocale"
    | "documentsRagMode"
    | "model"
    | "deletedTemperature"
    | "outputJsonSchema"
    | "fillFormEnabled"
    | "priorityCallsEnabled"
    | "providerOptions"
    | "memoryMode"
    | "followUpSuggestionsEnabled"
    | "followUpSuggestionsInstructions"
    | "followUpSuggestionsMax"
    | "variables"
    | "documentTagFilter"
    | "embeddingModel"
    | "customModelId"
    | VoiceFieldKey
  >
>

/** The voice of a revision: a speech model for each task, and the added model it may run on. */
export type VoiceFieldKey =
  | "dictationModel"
  | "dictationCustomModelId"
  | "readAloudModel"
  | "readAloudCustomModelId"
