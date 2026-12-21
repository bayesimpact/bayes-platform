import {
  AGENT_ANALYTICS_READ_PERMISSION,
  AGENT_MEMBER_DELETE_PERMISSION,
  AGENT_MEMBER_INVITE_PERMISSION,
  AGENT_MEMBER_READ_PERMISSION,
  AGENT_MEMBER_UPDATE_PERMISSION,
  AGENT_UPDATE_PERMISSION,
  type AgentModelsOutputDto,
  type AgentVersionOutputDto,
  agentModelsOutputSchema,
  agentVersionOutputSchema,
  type MyProjectOutputDto,
  type ProjectAgentOutputDto,
  projectAgentOutputSchema,
} from "@bayes-platform/studio-contracts"

/** An agent of `GET .../projects/:projectId/agents-with-drafts`, checked against the contract. */
export function buildProjectAgent(
  project: Pick<MyProjectOutputDto, "id">,
  overrides: Partial<ProjectAgentOutputDto> = {},
): ProjectAgentOutputDto {
  return projectAgentOutputSchema.parse({
    id: crypto.randomUUID(),
    name: "Helpful Assistant",
    type: "conversation",
    projectId: project.id,
    // What an owner of the agent holds, among the permissions the app reads.
    permissions: [
      AGENT_UPDATE_PERMISSION,
      AGENT_ANALYTICS_READ_PERMISSION,
      AGENT_MEMBER_READ_PERMISSION,
      AGENT_MEMBER_INVITE_PERMISSION,
      AGENT_MEMBER_UPDATE_PERMISSION,
      AGENT_MEMBER_DELETE_PERMISSION,
    ],
    ...overrides,
  })
}

const DAY = 24 * 60 * 60 * 1000

/** A version of an agent's settings, saved and without variables unless `overrides` says otherwise. */
export function buildAgentVersion(
  overrides: Partial<AgentVersionOutputDto> = {},
): AgentVersionOutputDto {
  return agentVersionOutputSchema.parse({
    id: crypto.randomUUID(),
    revision: 1,
    isDraft: false,
    isProduction: false,
    updatedAt: Date.now() - 10 * DAY,
    instructions: "You are a helpful assistant. Answer the customer's questions about the product.",
    variables: null,
    memoryMode: "off",
    model: "model-small",
    customModelId: null,
    providerOptions: { temperature: 1 },
    priorityCallsEnabled: false,
    embeddingModel: "embedding-small",
    documentsRagMode: "all",
    documentTagIds: [],
    documentTagFilter: null,
    resourceLibraryIds: [],
    fillFormEnabled: false,
    projectAgentSessionCategoryIds: [],
    usedProjectAgentSessionCategoryIds: [],
    mcpServers: [],
    followUpSuggestionsEnabled: false,
    followUpSuggestionsInstructions: null,
    followUpSuggestionsMax: 2,
    dictationModel: null,
    dictationCustomModelId: null,
    readAloudModel: null,
    readAloudCustomModelId: null,
    ...overrides,
  })
}

/**
 * The model catalog of a project: a small model of a provider with a priority tier, which takes
 * a temperature and a thinking level, a large one served outside the EU, with a thinking level
 * alone, a retired one, and a model the workspace added. For the voice: a transcription model,
 * one the workspace no longer offers, a speech synthesis model, and a transcription model the
 * workspace added.
 */
export function buildAgentModels(): AgentModelsOutputDto {
  return agentModelsOutputSchema.parse({
    models: [
      {
        model: "model-small",
        provider: "VERTEX-3",
        isAvailable: true,
        selfHosted: false,
        deprecation: null,
        servedOutsideEu: false,
        locations: ["eu", "us"],
        optionsSchema: {
          type: "object",
          properties: {
            temperature: { type: "number", minimum: 0, maximum: 2 },
            thinkingConfig: {
              type: "object",
              properties: { thinkingLevel: { type: "string", enum: ["low", "high"] } },
            },
            providerOptions: {
              type: "object",
              properties: {
                vertex: {
                  type: "object",
                  properties: { location: { type: "string", enum: ["eu", "us", "global"] } },
                },
              },
            },
          },
        },
        defaultOptions: { temperature: 1, thinkingConfig: { thinkingLevel: "low" } },
      },
      {
        model: "model-large",
        provider: "ANTHROPIC",
        isAvailable: true,
        selfHosted: false,
        deprecation: null,
        servedOutsideEu: true,
        locations: null,
        optionsSchema: {
          type: "object",
          properties: { effort: { type: "string", enum: ["low", "medium", "high"] } },
        },
        defaultOptions: { effort: "medium" },
      },
      {
        model: "model-retired",
        provider: "VERTEX",
        isAvailable: false,
        selfHosted: false,
        deprecation: { deprecatedOn: "2026-01-31", recommendedReplacement: "model-small" },
        servedOutsideEu: false,
        locations: null,
        optionsSchema: {},
        defaultOptions: {},
      },
    ],
    defaults: { agent: "model-small" },
    customModels: [{ id: crypto.randomUUID(), name: "Team model", baseModel: "model-small" }],
    selfHostedBy: null,
    speechModels: [
      {
        model: "transcription-small",
        task: "transcription",
        displayName: "Transcription Small",
        vendor: "OpenAI",
        isAvailable: true,
      },
      {
        model: "transcription-retired",
        task: "transcription",
        displayName: "Transcription Retired",
        vendor: "OpenAI",
        isAvailable: false,
      },
      {
        model: "voice-small",
        task: "synthesis",
        displayName: "Voice Small",
        vendor: "Google",
        isAvailable: true,
      },
    ],
    speechCustomModels: [
      {
        id: crypto.randomUUID(),
        name: "Team transcription",
        baseModel: "transcription-small",
        task: "transcription",
      },
    ],
  })
}
