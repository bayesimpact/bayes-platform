import { AgentModel } from "@bayes-platform/api-contracts"
import { userEvent, within } from "storybook/test"
import {
  agentFactory,
  agentModelsCatalogFactory,
  defaultAgentModels,
} from "@/common/features/agents/agent.factory"
import { agentSettingsFactory } from "@/common/features/agents/agent-settings/agent-settings.factory"
import type { Agent } from "@/common/features/agents/agents.models"
import type { IAgentsSpi } from "@/common/features/agents/agents.spi"
import type { Project } from "@/common/features/projects/projects.models"
import i18n from "@/i18n"

/** Serves the seeded data back so history/restore interactions work inside the story. */
export function buildMockAgentsService(listAgents: () => Agent[]): IAgentsSpi {
  return {
    getAll: async () => listAgents(),
    getAllWithDrafts: async () => listAgents(),
    // The operator's name and one added model, so the picker shows both, as on a real workspace.
    getAvailableModels: async () =>
      agentModelsCatalogFactory.build({
        selfHostedBy: "Bayes",
        customModels: [
          {
            id: "8f0c5a8e-2f7b-4c1e-9d3a-5b6e7f8a9b0c",
            name: "Gemma 4 on the new server",
            baseModel: AgentModel.Gemma4_26B,
          },
        ],
      }),
    createOne: async () => {
      throw new Error("createOne is not supported in this story")
    },
    duplicateOne: async () => {
      throw new Error("duplicateOne is not supported in this story")
    },
    // The editor saves the name by itself: the story accepts the save and keeps its seeded data.
    updateOne: async () => ({ success: true }),
    deleteOne: async () => {
      throw new Error("deleteOne is not supported in this story")
    },
  }
}

const sectionNameKeys = {
  general: "agentSettings:tabs.general",
  model: "agentSettings:tabs.model",
  sources: "agentSettings:tabs.sources",
  tools: "agentSettings:tabs.tools",
  orchestration: "agentSettings:tabs.orchestration",
} as const

/**
 * Opens a section from the editor's menu. The name comes from the translations, so the section
 * opens in whatever language Storybook shows: with an English name, the click fails without an
 * error in French and the story stays on the General section.
 */
export async function openEditorSection(
  canvasElement: HTMLElement,
  section: keyof typeof sectionNameKeys,
) {
  const canvas = within(canvasElement)
  const sectionButton = await canvas.findByRole(
    "button",
    { name: i18n.t(sectionNameKeys[section]) },
    { timeout: 10_000 },
  )
  await userEvent.click(sectionButton)
  return canvas
}

/**
 * A conversation agent whose instructions declare `{{topic}}`, with a default for it in its
 * settings. The factory randomizes the agent type: prompt variables only exist for a
 * conversation agent.
 */
export function buildAgentWithPromptVariables({
  project,
  agentId,
}: {
  project: Project
  agentId: string
}) {
  const agent = agentFactory.transient({ project }).build({
    id: agentId,
    name: "Helpful Assistant",
    type: "conversation",
    currentRevision: { number: 3 },
  })
  const agentSettings = agentSettingsFactory.transient({ agent }).build({
    name: "Helpful Assistant",
    description: "Answers questions about a given topic.",
    revision: 3,
    isDraft: false,
    isProduction: true,
    model: defaultAgentModels.agent,
    instructions: "You are a helpful assistant. Answer the user's questions about {{topic}}.",
    variables: { topic: "The new pricing page" },
  })
  return { agent, agentSettings }
}
