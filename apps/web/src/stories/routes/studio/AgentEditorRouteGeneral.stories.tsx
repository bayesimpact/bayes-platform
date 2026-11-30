import type { Meta, StoryObj } from "@storybook/react-vite"
import { buildDecorator } from "@/stories/decorators"
import { buildAgentVersionsBackend } from "@/stories/routes/studio/agent/agent-versions"
import {
  buildAgentWithPromptVariables,
  buildMockAgentsService,
} from "@/stories/routes/studio/agent-editor"
import { buildStudioData } from "@/stories/routes/studio/helpers"
import { mergeSeeds, seed } from "@/stories/seed"
import editorMeta, { type StoryArgs } from "./AgentEditorRoute.stories"

/**
 * The General section of the agent editor, the one the editor opens on. The stories sit in a
 * folder of their own under the editor's stories, and reuse its route. The title is written
 * out: Storybook reads it from the source.
 */
const meta = {
  ...editorMeta,
  title: "routes/studio/project/agent/edit/general",
} satisfies Meta<typeof editorMeta.args>

export default meta
type Story = StoryObj<typeof editorMeta>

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
          seed.conversationAgentSessions({ [agent.id]: [] }),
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
