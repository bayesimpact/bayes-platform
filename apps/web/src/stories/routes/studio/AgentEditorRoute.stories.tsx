import {
  AgentModel,
  DOCUMENT_READ_PERMISSION,
  DOCUMENT_UPDATE_PERMISSION,
  DocumentsRagMode,
  EmbeddingModel,
} from "@bayes-platform/api-contracts"
import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, within } from "storybook/test"
import {
  agentFactory,
  catalogDefaultOptions,
  defaultAgentModels,
} from "@/common/features/agents/agent.factory"
import { agentSettingsFactory } from "@/common/features/agents/agent-settings/agent-settings.factory"
import i18n from "@/i18n"
import { buildDecorator, render } from "@/stories/decorators"
import {
  buildAgentVersions,
  buildAgentVersionsBackend,
} from "@/stories/routes/studio/agent/agent-versions"
import {
  buildAgentWithPromptVariables,
  buildMockAgentsService,
} from "@/stories/routes/studio/agent-editor"
import {
  buildStudioData,
  type StudioStoryArgs,
  studioStoryArgs,
  studioStoryArgTypes,
} from "@/stories/routes/studio/helpers"
import { mergeSeeds, seed } from "@/stories/seed"
import { agentEmbedConfigFactory } from "@/studio/features/agent-embed-configs/agent-embed-configs.factory"
import type { AgentEmbedConfig } from "@/studio/features/agent-embed-configs/agent-embed-configs.models"
import { agentSubAgentFactory } from "@/studio/features/agent-sub-agents/agent-sub-agents.factory"
import { documentTagFactory } from "@/studio/features/document-tags/document-tags.factory"
import { projectEmbeddingModelFactory } from "@/studio/features/project-embedding-models/project-embedding-models.factory"
import type { IProjectEmbeddingModelsSpi } from "@/studio/features/project-embedding-models/project-embedding-models.spi"
import { resourceLibraryFactory } from "@/studio/features/resource-libraries/resource-libraries.factory"
import { StudioRoutes } from "@/studio/routes/helpers"
import { studioRoutes } from "@/studio/routes/StudioRoutes"

type StoryArgs = StudioStoryArgs & {
  withSubAgents?: boolean
  /** Unpublished draft revision — drives whether the header's publish button is enabled. */
  withDraft?: boolean
  /** Puts the agent on a retired model so the deprecation banner renders. */
  withDeprecatedModel?: boolean
  /** Turns the priority tier on; pair it with the `llm-priority-calls` flag to see the toggle. */
  withPriorityCalls?: boolean
  /** Puts the agent on Gemma 4 26B with thinking on; pair it with the `gemma` flag. */
  withGemmaThinking?: boolean
  /** A fresh copy: its only revision is draft 1, never published. */
  unpublished?: boolean
  /** Gemini (default) and bge-m3 embedded the project; pair it with the `embedding-models` flag. */
  withEmbeddingModels?: boolean
  /** The agent searches tagged documents and surfaces a resource library (Sources tab). */
  withSources?: boolean
  /** The agent suggests follow-up questions, with instructions (Tools tab). */
  withFollowUpQuestions?: boolean
  /** The agent greets in English and Spanish pages beside its own greeting (General tab). */
  withGreetingsByLanguage?: boolean
  /** Saved revision in production; the newest saved one when unset. */
  productionRevision?: number
  /** The saved embed configuration (Embed tab); the integration is on unless it says otherwise. */
  embedConfig?: Partial<
    Pick<
      AgentEmbedConfig,
      "isEnabled" | "integrationMode" | "allowedOrigins" | "isPublicPageEnabled"
    >
  >
}

function buildMockProjectEmbeddingModelsService(
  embeddingModels: ReturnType<typeof projectEmbeddingModelFactory.build>[],
): IProjectEmbeddingModelsSpi {
  return {
    getAll: async () => embeddingModels,
    createOne: async () => {
      throw new Error("createOne is not supported in this story")
    },
    updateOne: async () => {
      throw new Error("updateOne is not supported in this story")
    },
  }
}
/**
 * The agent editor as it opens, on its General section: one story per state of the agent. The
 * other sections have a story file each, in a folder beside this one, and reuse this meta.
 */
const meta = {
  title: "routes/studio/project/agent/edit/general",
  parameters: { layout: "fullscreen" },
  argTypes: {
    ...studioStoryArgTypes,
    withSubAgents: { control: "boolean" },
    withDraft: { control: "boolean" },
    withDeprecatedModel: { control: "boolean" },
    withPriorityCalls: { control: "boolean" },
    withGemmaThinking: { control: "boolean" },
    unpublished: { control: "boolean" },
    withEmbeddingModels: { control: "boolean" },
    withSources: { control: "boolean" },
    withFollowUpQuestions: { control: "boolean" },
    withGreetingsByLanguage: { control: "boolean" },
    productionRevision: { control: { type: "number", min: 1 } },
    embedConfig: { control: "object" },
  },
  args: {
    ...studioStoryArgs,
    featureFlags: [...studioStoryArgs.featureFlags, "agent-orchestration"],
    withAgents: true,
    withSubAgents: true,
    withDraft: true,
    withDeprecatedModel: false,
    withPriorityCalls: false,
    withGemmaThinking: false,
    unpublished: false,
    withEmbeddingModels: false,
    withSources: false,
    withFollowUpQuestions: false,
    withGreetingsByLanguage: false,
  },
  render: render({ routes: studioRoutes, path: StudioRoutes.agentEdit.path }),
} satisfies Meta<StoryArgs>

export default meta
type Story = StoryObj<typeof meta>

export const ConversationAgent: Story = {
  decorators: [
    buildDecorator<StoryArgs>(
      ({
        withSubAgents,
        withDraft,
        withDeprecatedModel,
        withPriorityCalls,
        withGemmaThinking,
        unpublished,
        withEmbeddingModels,
        withSources,
        withFollowUpQuestions,
        withGreetingsByLanguage,
        productionRevision,
        embedConfig,
        ...args
      }) => {
        const { baseSeeds, agents, project } = buildStudioData({ ...args, withAgents: true })
        // Listing and enabling embedding models need the document permissions on the project.
        const embeddingSeeds = withEmbeddingModels
          ? seed.projects(
              [
                {
                  ...project,
                  featureFlags: args.featureFlags ?? project.featureFlags,
                  permissions: [DOCUMENT_READ_PERMISSION, DOCUMENT_UPDATE_PERMISSION],
                },
              ],
              { currentId: project.id },
            )
          : {}
        const embeddingModels = withEmbeddingModels
          ? [
              projectEmbeddingModelFactory
                .default()
                .transient({ project })
                .build({ modelName: EmbeddingModel.GeminiEmbedding001 }),
              projectEmbeddingModelFactory.completed().transient({ project }).build(),
            ]
          : []
        const [firstAgent, ...rawChildAgents] = agents
        if (!firstAgent) {
          throw new Error("Agent editor route story requires a parent agent")
        }
        // A conversation agent: the agent list drops the conversations of any other type.
        const rawParentAgent = unpublished
          ? agentFactory
              .unpublished()
              .transient({ project })
              .build({ id: firstAgent.id, name: firstAgent.name, type: "conversation" })
          : { ...firstAgent, type: "conversation" as const }
        const documentTags = withSources
          ? [
              documentTagFactory.transient({ project }).build({ name: "Product" }),
              documentTagFactory.transient({ project }).build({ name: "Support" }),
            ]
          : []
        const resourceLibraries = withSources
          ? [resourceLibraryFactory.transient({ project }).build({ title: "Getting Started" })]
          : []
        const parentAgentSettings = agentSettingsFactory
          .transient({ agent: rawParentAgent })
          .build({
            name: "Helpful Assistant",
            instructions: "You are a helpful assistant.",
            revision: 3,
            isDraft: !!withDraft,
            model: withGemmaThinking
              ? AgentModel.Gemma4_26B
              : withDeprecatedModel
                ? AgentModel.Gemini25Flash
                : defaultAgentModels.agent,
            ...(withGemmaThinking
              ? {
                  providerOptions: {
                    ...catalogDefaultOptions(AgentModel.Gemma4_26B),
                    providerOptions: { gemma: { thinkingLevel: "on" } },
                  },
                }
              : {}),
            priorityCallsEnabled: !!withPriorityCalls,
            ...(withGreetingsByLanguage
              ? {
                  greetingMessage: "Bonjour ! Je réponds à vos questions sur nos offres.",
                  greetingMessagesByLocale: {
                    en: "Hello! I answer your questions about our plans.",
                    es: "¡Hola! Respondo a sus preguntas sobre nuestras ofertas.",
                  },
                }
              : {}),
            followUpSuggestionsEnabled: !!withFollowUpQuestions,
            followUpSuggestionsInstructions: withFollowUpQuestions
              ? "Only when the answer contains a difficult term."
              : null,
            followUpSuggestionsMax: withFollowUpQuestions ? 3 : 2,
            documentsRagMode: withSources ? DocumentsRagMode.Tags : DocumentsRagMode.All,
            documentTagIds: documentTags.slice(0, 1).map((documentTag) => documentTag.id),
            resourceLibraryIds: resourceLibraries.map((resourceLibrary) => resourceLibrary.id),
            // On bge-m3 while the project defaults to Gemini, so both badges show in the manager.
            embeddingModel: withEmbeddingModels
              ? EmbeddingModel.BgeM3
              : EmbeddingModel.GeminiEmbedding001,
          })
        const childAgents = rawChildAgents.map((agent, index) => ({
          ...agent,
          name: index === 0 ? "Research Agent" : "Summary Bot",
          type: "conversation" as const,
        }))
        const subAgents =
          withSubAgents && childAgents[0]
            ? [
                agentSubAgentFactory
                  .transient({ parentAgent: rawParentAgent, childAgent: childAgents[0] })
                  .build({
                    toolName: "ask_research_agent",
                    description: "Use for research and source discovery questions.",
                  }),
              ]
            : []

        // A copy never saved only has its draft; otherwise saved revisions, the draft on top.
        const backend = buildAgentVersionsBackend(
          unpublished
            ? {
                agent: rawParentAgent,
                versions: [{ ...parentAgentSettings, revision: 1, isDraft: true }],
              }
            : buildAgentVersions({
                agent: rawParentAgent,
                base: parentAgentSettings,
                savedCount: withDraft ? 2 : 3,
                productionRevision,
                withDraft,
              }),
        )
        const parentAgent = backend.getAgent()
        const allAgents = [parentAgent, ...childAgents]
        const versions = backend.getVersions()

        return {
          state: mergeSeeds(
            baseSeeds,
            seed.agents(allAgents, { currentId: rawParentAgent.id }),
            seed.studio.agentSubAgents(subAgents),
            seed.studio.documentTags(documentTags),
            seed.studio.resourceLibraries(resourceLibraries),
            seed.studio.agentHistory({ agentId: rawParentAgent.id, versions }),
            // The Orchestration section shows the instructions of each agent it offers as a sub-agent.
            ...childAgents.map((childAgent) =>
              seed.studio.agentHistory({
                agentId: childAgent.id,
                versions: [agentSettingsFactory.transient({ agent: childAgent }).build()],
              }),
            ),
            seed.studio.mcpServers([]),
            seed.studio.projectEmbeddingModels(embeddingModels),
            // Embedding is on, so the Embed section shows its snippet, links and public API.
            seed.studio.agentEmbedConfig(
              agentEmbedConfigFactory
                .transient({ agent: rawParentAgent })
                .build({ isEnabled: true, ...embedConfig }),
            ),
            embeddingSeeds,
          ),
          services: {
            agents: buildMockAgentsService(() => [backend.getAgent(), ...childAgents]),
            agentSettings: backend.agentSettings,
            projectEmbeddingModels: buildMockProjectEmbeddingModelsService(embeddingModels),
          },
        }
      },
    ),
  ],
}

/**
 * The managers keep version 1 in production while versions 2 and 3 are saved: the editor works on
 * the newest one, and the header says plainly that another version is live.
 */
export const OlderVersionInProduction: Story = {
  args: { withDraft: false, productionRevision: 1 },
  decorators: ConversationAgent.decorators,
}

/** A fresh copy of an agent opens here: its settings are a draft that was never published. */
export const UnpublishedCopy: Story = {
  args: { unpublished: true, withSubAgents: true },
  decorators: ConversationAgent.decorators,
}

/**
 * An agent that greets in more page languages than its own greeting: one field per language
 * added under the greeting, and the button that adds another.
 */
export const WithGreetingsByLanguage: Story = {
  args: { withGreetingsByLanguage: true },
  decorators: ConversationAgent.decorators,
}

export const OnDeprecatedModel: Story = {
  args: { withDeprecatedModel: true },
  decorators: ConversationAgent.decorators,
}

/**
 * The General section with the prompt-variables part: the agent's instructions (edited right
 * above it) declare `{{topic}}` and the settings hold a default for it, so the part renders
 * with that default filled in.
 */
export const WithPromptVariables: Story = {
  args: {
    featureFlags: ["agent-prompt-variables"],
    withAgents: true,
  },
  decorators: [
    buildDecorator<StoryArgs>((args) => {
      const { baseSeeds, agents, project } = buildStudioData({ ...args, withAgents: true })
      const [firstAgent] = agents
      if (!firstAgent) {
        throw new Error("Prompt variables route story requires an agent")
      }
      const { agent, agentSettings } = buildAgentWithPromptVariables({
        project,
        agentId: firstAgent.id,
      })

      return {
        state: mergeSeeds(
          baseSeeds,
          seed.agents([agent], { currentId: agent.id }),
          seed.studio.agentHistory({ agentId: agent.id, versions: [agentSettings] }),
          seed.studio.documentTags([]),
          seed.studio.mcpServers([]),
        ),
        services: {
          agents: buildMockAgentsService(() => [agent]),
          agentSettings: buildAgentVersionsBackend({ agent, versions: [agentSettings] })
            .agentSettings,
        },
      }
    }),
  ],
}

/**
 * An extraction agent, as it opens right after its creation: the same editor page as a
 * conversation agent, with one entry to its versions.
 */
export const ExtractionAgent: Story = {
  // An extraction agent has no sources, tools, sub-agents or embedding models.
  argTypes: {
    withSubAgents: { control: false },
    withPriorityCalls: { control: false },
    unpublished: { control: false },
    withEmbeddingModels: { control: false },
    withSources: { control: false },
    withFollowUpQuestions: { control: false },
  },
  args: { withDraft: false },
  decorators: [
    buildDecorator<StoryArgs>(({ withDraft, withDeprecatedModel, ...args }) => {
      const { baseSeeds, agents } = buildStudioData({ ...args, withAgents: true })
      const [firstAgent] = agents
      if (!firstAgent) {
        throw new Error("Agent editor route story requires an agent")
      }
      const agent = { ...firstAgent, name: "Helpful Assistant", type: "extraction" as const }
      const publishedSettings = agentSettingsFactory.transient({ agent }).build({
        name: "Helpful Assistant",
        instructions: "Extract the title and summary of the document.",
        revision: 1,
        isDraft: false,
        isProduction: true,
        model: withDeprecatedModel ? AgentModel.Gemini25Flash : defaultAgentModels.agent,
      })
      // With a draft, an unpublished revision 2 sits on top of the published revision 1.
      const versions = withDraft
        ? [
            { ...publishedSettings, revision: 2, isDraft: true, isProduction: false },
            publishedSettings,
          ]
        : [publishedSettings]

      return {
        state: mergeSeeds(
          baseSeeds,
          seed.agents([agent], { currentId: agent.id }),
          seed.studio.agentHistory({ agentId: agent.id, versions }),
          seed.studio.mcpServers([]),
        ),
        services: {
          agents: buildMockAgentsService(() => [agent]),
          agentSettings: buildAgentVersionsBackend({ agent, versions }).agentSettings,
        },
      }
    }),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await canvas.findByRole(
      "button",
      { name: i18n.t("agentSettings:tabs.output") },
      { timeout: 10_000 },
    )
    await expect(
      canvas.getAllByRole("button", { name: i18n.t("agentSettings:history.manage") }),
    ).toHaveLength(1)
  },
}
