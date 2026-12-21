import {
  AgentMemoryMode,
  DocumentsRagMode,
  EmbeddingModel,
  FOLLOW_UP_SUGGESTIONS_DEFAULT_MAX,
  type outputJsonSchemaSchema,
} from "@bayes-platform/api-contracts"
import { faker } from "@faker-js/faker"
import { Factory } from "fishery"
import type { z } from "zod"
import { catalogDefaultOptions, defaultAgentModels } from "../agent.factory"
import type { Agent } from "../agents.models"
import type { AgentSettings } from "./agent-settings.models"

type OutputJsonSchema = z.infer<typeof outputJsonSchemaSchema>

type AgentSettingsTransientParams = {
  agent: Agent
}

class AgentOutputJsonSchemaFactory extends Factory<OutputJsonSchema> {}

export const agentOutputJsonSchemaFactory = AgentOutputJsonSchemaFactory.define(({ params }) => {
  const properties: OutputJsonSchema["properties"] = (params.properties ?? {
    title: { type: "string", description: faker.lorem.sentence() },
    summary: { type: "string", description: faker.lorem.sentence() },
  }) as OutputJsonSchema["properties"]
  return {
    type: "object" as const,
    properties,
    required: params.required ?? Object.keys(properties).slice(0, 1),
  }
})

class AgentSettingsFactory extends Factory<AgentSettings, AgentSettingsTransientParams> {
  /** A conversation agent with the fillForm tool enabled and a form definition. */
  fillForm() {
    return this.params({
      fillFormEnabled: true,
      outputJsonSchema: agentOutputJsonSchemaFactory.build(),
    })
  }

  priorityCalls() {
    return this.params({ priorityCallsEnabled: true })
  }

  /** A conversation agent that asks before remembering what it infers. */
  memory() {
    return this.params({ memoryMode: AgentMemoryMode.Ask })
  }
}

export const agentSettingsFactory = AgentSettingsFactory.define(({ params, transientParams }) => {
  const { agent } = transientParams
  if (!agent) {
    throw new Error("Agent must be provided in transient params to build an Agent Settings")
  }

  return {
    agentId: agent.id ?? params.agentId ?? faker.string.uuid(),
    createdAt: params.createdAt ?? faker.date.past().getTime(),
    instructions: params.instructions ?? faker.lorem.paragraph(),
    documentsRagMode: params.documentsRagMode ?? DocumentsRagMode.None,
    documentTagIds: params.documentTagIds ?? [],
    documentTagFilter:
      (params.documentTagFilter as AgentSettings["documentTagFilter"] | undefined) ?? null,
    embeddingModel: params.embeddingModel ?? EmbeddingModel.GeminiEmbedding001,
    resourceLibraryIds: params.resourceLibraryIds ?? [],
    fillFormEnabled: params.fillFormEnabled ?? false,
    priorityCallsEnabled: params.priorityCallsEnabled ?? false,
    greetingMessage: params.greetingMessage ?? undefined,
    greetingMessagesByLocale:
      (params.greetingMessagesByLocale as Record<string, string> | undefined) ?? null,
    id: params.id ?? faker.string.uuid(),
    revision: params.revision ?? 1,
    name: params.name ?? "",
    description: params.description ?? "",
    variables: (params.variables as Record<string, string> | undefined) ?? null,
    isDraft: !!params.isDraft,
    isArchived: !!params.isArchived,
    isProduction: !!params.isProduction,
    model: params.model ?? defaultAgentModels.agent,
    projectAgentSessionCategoryIds: params.projectAgentSessionCategoryIds ?? [],
    providerOptions:
      (params.providerOptions as Record<string, unknown> | undefined) ??
      catalogDefaultOptions(params.model ?? defaultAgentModels.agent),
    updatedAt: params.updatedAt ?? faker.date.recent().getTime(),
    usedProjectAgentSessionCategoryIds: params.usedProjectAgentSessionCategoryIds ?? [],
    mcpServers: params.mcpServers ?? [],
    memoryMode: params.memoryMode ?? AgentMemoryMode.Off,
    followUpSuggestionsEnabled: params.followUpSuggestionsEnabled ?? false,
    followUpSuggestionsInstructions: params.followUpSuggestionsInstructions ?? null,
    followUpSuggestionsMax: params.followUpSuggestionsMax ?? FOLLOW_UP_SUGGESTIONS_DEFAULT_MAX,
    customModelId: params.customModelId ?? null,
    dictationModel: params.dictationModel ?? null,
    dictationCustomModelId: params.dictationCustomModelId ?? null,
    readAloudModel: params.readAloudModel ?? null,
    readAloudCustomModelId: params.readAloudCustomModelId ?? null,
  } satisfies AgentSettings
})
