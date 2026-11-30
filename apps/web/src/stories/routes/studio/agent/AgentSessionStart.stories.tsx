import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, userEvent, waitFor, within } from "storybook/test"
import { conversationAgentSessionFactory } from "@/common/features/agents/agent-sessions/agent-session.factory"
import type { IConversationAgentSessionsSpi } from "@/common/features/agents/agent-sessions/conversation/conversation-agent-sessions.spi"
import i18n from "@/i18n"
import { buildDecorator, render } from "@/stories/decorators"
import { buildAgentVersionsBackend } from "@/stories/routes/studio/agent/agent-versions"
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
import { StudioRoutes } from "@/studio/routes/helpers"
import { studioRoutes } from "@/studio/routes/StudioRoutes"

/**
 * The start of a playground chat. The stories open the agent's page, where its conversations
 * are listed under a card that starts a new one, and sit in a folder under the playground
 * session's stories.
 */
const meta = {
  title: "routes/studio/project/agent/session/start",
  parameters: { layout: "fullscreen" },
  argTypes: studioStoryArgTypes,
  args: { ...studioStoryArgs, withAgents: true },
  render: render({ routes: studioRoutes, path: StudioRoutes.agent.path }),
} satisfies Meta<StudioStoryArgs>

export default meta
type Story = StoryObj<typeof meta>

/** Creates a playground session on demand so the "Start chat" flow works inside the story. */
function buildMockConversationAgentSessionsService(): IConversationAgentSessionsSpi {
  return {
    getAll: async () => [],
    createOne: async (params) =>
      conversationAgentSessionFactory
        .transient({ agent: { id: params.agentId } })
        .build({ type: "playground" }),
    deleteOne: async () => {
      throw new Error("deleteOne is not supported in this story")
    },
    listSubSessions: async () => [],
  }
}

/**
 * Starting a playground chat for an agent whose instructions declare {{variables}}: the
 * button of the "New Chat" card opens a dialog to collect the values instead of creating the
 * session right away. {{topic}} has a default in the settings, so its field is optional and "Start
 * chat" is enabled from the start; blanks fall back to the default.
 */
export const WithPromptVariables: Story = {
  args: {
    featureFlags: ["agent-prompt-variables"],
    withAgents: true,
  },
  decorators: [
    buildDecorator<StudioStoryArgs>((args) => {
      // isStudioInterface() reads window.location, which still points at Storybook inside the
      // story iframe: serve the studio prefix so the session the story creates is a "playground" one.
      window.history.pushState({}, "", StudioRoutes.home.path)
      const { baseSeeds, agents, project } = buildStudioData({ ...args, withAgents: true })
      const [firstAgent] = agents
      if (!firstAgent) {
        throw new Error("Prompt variables session story requires an agent")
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
          seed.conversationAgentSessions({ [agent.id]: [] }),
          seed.studio.documentTags([]),
          seed.studio.mcpServers([]),
        ),
        services: {
          agents: buildMockAgentsService(() => [agent]),
          agentSettings: buildAgentVersionsBackend({ agent, versions: [agentSettings] })
            .agentSettings,
          conversationAgentSessions: buildMockConversationAgentSessionsService(),
        },
      }
    }),
  ],
  play: async ({ canvasElement }) => {
    const newChatButton = await within(canvasElement).findByRole(
      "button",
      { name: i18n.t("actions:create") },
      { timeout: 10_000 },
    )
    await userEvent.click(newChatButton)
    // The dialog renders outside the canvas, and fades in: the check waits for the end of the fade.
    const dialog = await within(document.body).findByRole("dialog")
    await waitFor(() => expect(dialog).toBeVisible())
  },
}
