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
      | "embeddingModel"
      | "customModelId"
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
    | "embeddingModel"
    | "customModelId"
  >
>
