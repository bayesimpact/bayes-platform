import { AgentModel } from "@bayes-platform/api-contracts"
import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, userEvent, within } from "storybook/test"
import {
  agentFactory,
  agentModelsCatalogFactory,
  defaultAgentModels,
} from "@/common/features/agents/agent.factory"
import { agentSettingsFactory } from "@/common/features/agents/agent-settings/agent-settings.factory"
import type { Agent } from "@/common/features/agents/agents.models"
import { buildDecorator, render } from "@/stories/decorators"
import {
  buildAgentVersions,
  buildAgentVersionsBackend,
} from "@/stories/routes/studio/agent/agent-versions"
import {
  buildStudioData,
  type StudioStoryArgs,
  studioStoryArgs,
  studioStoryArgTypes,
} from "@/stories/routes/studio/helpers"
import { mergeSeeds, seed } from "@/stories/seed"
import { StudioRoutes } from "@/studio/routes/helpers"
import { studioRoutes } from "@/studio/routes/StudioRoutes"

type AgentType = Agent["type"]

type StoryArgs = StudioStoryArgs & {
  agentType: AgentType
  /** Unpublished draft revision — drives whether the header's publish button is enabled. */
  withDraft?: boolean
  /** A fresh copy: its settings are draft revision 1, and it was never published. */
  unpublished?: boolean
  /** Puts the agent on a retired model so the deprecation banner renders. */
  withDeprecatedModel?: boolean
  /** Grants the safety review of the current agent: the header shows the safety entry. */
  canReviewConversations?: boolean
  /** How many saved revisions the agent has. */
  savedCount?: number
  /** Saved revision in production; the newest saved one when unset. */
  productionRevision?: number
}

const meta = {
  title: "routes/studio/project/agent",
  parameters: { layout: "fullscreen" },
  argTypes: {
    ...studioStoryArgTypes,
    withAgents: { control: undefined },
    agentType: {
      control: "select",
      options: ["conversation", "extraction"] satisfies AgentType[],
    },
    withDraft: { control: "boolean" },
    unpublished: { control: "boolean" },
    withDeprecatedModel: { control: "boolean" },
    canReviewConversations: { control: "boolean" },
    savedCount: { control: { type: "number", min: 1, max: 5 } },
    productionRevision: { control: { type: "number", min: 1 } },
  },
  args: {
    ...studioStoryArgs,
    withAgents: true,
    agentType: "conversation",
    withDraft: false,
    unpublished: false,
    withDeprecatedModel: false,
    canReviewConversations: false,
    savedCount: 1,
  },
  render: render({ routes: studioRoutes, path: StudioRoutes.agent.path }),
} satisfies Meta<StoryArgs>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  decorators: [
    buildDecorator<StoryArgs>(
      ({
        agentType,
        withDraft,
        unpublished,
        withDeprecatedModel,
        canReviewConversations,
        savedCount = 1,
        productionRevision,
        ...args
      }) => {
        const { baseSeeds, user, project, agents } = buildStudioData(args)
        const [firstAgent, ...restAgents] = agents
        const rawAgent = unpublished
          ? agentFactory
              .unpublished()
              .transient({ project })
              .build({ id: firstAgent?.id, name: firstAgent?.name, type: agentType })
          : agentFactory.transient({ project }).build({ ...firstAgent, type: agentType })
        const baseSettings = agentSettingsFactory.transient({ agent: rawAgent }).build({
          revision: 1,
          model: withDeprecatedModel ? AgentModel.Gemini25Flash : defaultAgentModels.agent,
        })
        // A copy that was never saved only has its draft; otherwise saved revisions, one of them
        // in production, and the draft on top when there is one.
        const backend = buildAgentVersionsBackend(
          unpublished
            ? { agent: rawAgent, versions: [{ ...baseSettings, isDraft: true }] }
            : buildAgentVersions({
                agent: rawAgent,
                base: baseSettings,
                savedCount,
                productionRevision,
                withDraft,
              }),
        )
        const currentAgent = backend.getAgent()

        return {
          state: mergeSeeds(
            baseSeeds,
            seed.me({
              ...user,
              conversationReviewAgentIds: canReviewConversations ? [currentAgent.id] : [],
            }),
            seed.agents([...restAgents, currentAgent], { currentId: currentAgent.id }),
            seed.studio.agentHistory({ agentId: currentAgent.id, versions: backend.getVersions() }),
          ),
          services: {
            agents: {
              getAll: async () => [...restAgents, backend.getAgent()],
              getAllWithDrafts: async () => [...restAgents, backend.getAgent()],
              getAvailableModels: async () => agentModelsCatalogFactory.build(),
              createOne: async () => {
                throw new Error("createOne is not supported in this story")
              },
              duplicateOne: async () => {
                throw new Error("duplicateOne is not supported in this story")
              },
              updateOne: async () => {
                throw new Error("updateOne is not supported in this story")
              },
              deleteOne: async () => {
                throw new Error("deleteOne is not supported in this story")
              },
            },
            agentSettings: backend.agentSettings,
          },
        }
      },
    ),
  ],
}

/**
 * Five saved versions, version 2 in production: the header says which one is live, and the
 * managers switch it from there.
 */
export const AgentOlderVersionInProduction: Story = {
  args: { savedCount: 5, productionRevision: 2 },
  decorators: Default.decorators,
}

export const AgentConversation: Story = {
  args: {
    organizationMembershipRole: "owner",
    projectMembershipRole: "owner",
    agentMembershipRole: "owner",
    featureFlags: [],
    withAgents: true,
    agentType: "conversation",
  },
  decorators: Default.decorators,
}

export const AgentExtraction: Story = {
  args: {
    ...AgentConversation.args,
    agentType: "extraction",
    withDraft: true,
  },
  decorators: Default.decorators,
}

export const AgentOnDeprecatedModel: Story = {
  args: {
    ...AgentConversation.args,
    withDeprecatedModel: true,
  },
  decorators: Default.decorators,
}

export const AgentConvForConversationReviewer: Story = {
  args: {
    ...AgentConversation.args,
    canReviewConversations: true,
  },
  decorators: Default.decorators,
}

/** A fresh copy of an agent: its settings are a draft that was never published. */
export const AgentUnpublishedCopy: Story = {
  args: {
    ...AgentConversation.args,
    unpublished: true,
  },
  decorators: Default.decorators,
}

/** The duplicate dialog of an agent with a draft: the copy starts from the draft or the published version. */
export const AgentDuplicateWithDraft: Story = {
  args: {
    ...AgentConversation.args,
    withDraft: true,
  },
  decorators: Default.decorators,
  play: async ({ canvasElement }) => {
    // The dialog renders in a portal, outside the story's canvas.
    const page = within(canvasElement.ownerDocument.body)
    await userEvent.click(await page.findByRole("button", { name: "Duplicate" }))
    const dialog = await page.findByRole("dialog", { name: "Duplicate Agent" })
    await expect(within(dialog).getByRole("radio", { name: /Draft \(version 2\)/ })).toBeChecked()
  },
}
