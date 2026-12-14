import { DocumentsRagMode } from "@bayes-platform/api-contracts"
import type { Meta, StoryObj } from "@storybook/react-vite"
import { withRouter } from "storybook-addon-remix-react-router"
import { agentFactory } from "@/common/features/agents/agent.factory"
import {
  agentOutputJsonSchemaFactory,
  agentSettingsFactory,
} from "@/common/features/agents/agent-settings/agent-settings.factory"
import { organizationFactory } from "@/common/features/organizations/organization.factory"
import {
  projectAgentSessionCategoryFactory,
  projectFactory,
} from "@/common/features/projects/projects.factory"
import { withRedux } from "@/stories/decorators"
import { mergeSeeds, seed } from "@/stories/seed"
import { AgentEditor } from "@/studio/features/agents/components/AgentEditor"
import { documentTagFactory } from "@/studio/features/document-tags/document-tags.factory"
import {
  buildPdfExportMcpServer,
  mcpServerFactory,
} from "@/studio/features/mcp-servers/mcp-servers.factory"

const organization = organizationFactory.build()
const billingCategory = projectAgentSessionCategoryFactory.build({
  name: "Billing",
  description:
    "The user asks how an amount was calculated, disputes a charge or asks about payment terms.",
})
const supportCategory = projectAgentSessionCategoryFactory.build({
  name: "Support",
  description: "The user needs help to use the product or reports that something does not work.",
})
// A category created before descriptions existed: a name only.
const onboardingCategory = projectAgentSessionCategoryFactory.build({ name: "Onboarding" })
const project = projectFactory
  .transient({ organization })
  .build({ agentSessionCategories: [billingCategory, supportCategory, onboardingCategory] })
const projectWithOrchestration = {
  ...project,
  featureFlags: ["agent-orchestration" as const],
}
const projectWithMcp = {
  ...project,
  featureFlags: ["agent-mcp" as const],
}
const mcpServers = [
  buildPdfExportMcpServer(project),
  ...mcpServerFactory.transient({ project }).buildList(3),
]
const enabledMcpServers = mcpServers.map((server) => ({
  id: server.id,
  name: server.name,
  enabled: true,
}))

const productTag = documentTagFactory.transient({ project }).build({ name: "Product" })
const pricingTag = documentTagFactory.transient({ project }).build({ name: "Pricing" })
const documentTags = [productTag, pricingTag]

const mockOutputJsonSchema = agentOutputJsonSchemaFactory.build()

const conversationAgent = agentFactory.transient({ project }).build({
  type: "conversation",
  name: "Helpful Assistant",
})
const conversationAgentSettings = agentSettingsFactory
  .transient({ agent: conversationAgent })
  .build({
    documentTagIds: [productTag.id],
    documentsRagMode: DocumentsRagMode.Tags,
    projectAgentSessionCategoryIds: [billingCategory.id],
    usedProjectAgentSessionCategoryIds: [billingCategory.id],
    greetingMessage: "Hi! How can I help you today?",
  })

const resourceAgent = agentFactory.transient({ project }).build({
  type: "conversation",
  name: "Resource Navigator",
})

const policyAgent = agentFactory.transient({ project }).build({
  type: "conversation",
  name: "Policy Analyst",
})

const extractionAgent = agentFactory.transient({ project }).build({
  type: "extraction",
  name: "Document Extractor",
})
const extractionAgentSettings = agentSettingsFactory.transient({ agent: extractionAgent }).build({
  documentsRagMode: DocumentsRagMode.None,
  outputJsonSchema: mockOutputJsonSchema,
  greetingMessage: undefined,
})

// A conversation agent with the fillForm tool enabled — the editor shows the Tools tab.
const fillFormAgent = agentFactory.transient({ project }).build({
  type: "conversation",
  name: "Intake Assistant",
})
const fillFormAgentSettings = agentSettingsFactory
  .fillForm()
  .transient({ agent: fillFormAgent })
  .build({
    documentsRagMode: DocumentsRagMode.None,
    outputJsonSchema: mockOutputJsonSchema,
    greetingMessage: "Welcome — let's get started. I'll ask a few questions.",
  })

const meta = {
  title: "routes/studio/project/agent/AgentEditor",
  component: AgentEditor,
  decorators: [
    withRouter,
    withRedux({
      state: mergeSeeds(seed.currentProject(project), seed.studio.documentTags(documentTags)),
    }),
  ],
  parameters: { layout: "fullscreen" },
  args: {},
} satisfies Meta<typeof AgentEditor>

export default meta
type Story = StoryObj<typeof meta>

export const ConversationEdit: Story = {
  decorators: [
    withRedux({
      state: mergeSeeds(
        seed.currentProject(projectWithOrchestration),
        seed.studio.documentTags(documentTags),
        seed.agents([conversationAgent, resourceAgent, policyAgent], {
          currentId: conversationAgent.id,
        }),
      ),
    }),
  ],
  args: {
    agent: conversationAgent,
    agentSettings: conversationAgentSettings,
  },
}

/** The categories tab: each category of the project, with its description when it has one. */
export const ConversationCategories: Story = {
  decorators: [
    withRedux({
      state: mergeSeeds(
        seed.currentProject(project),
        seed.studio.documentTags(documentTags),
        seed.studio.mcpServers([]),
        seed.agents([conversationAgent], { currentId: conversationAgent.id }),
      ),
    }),
  ],
  args: {
    agent: conversationAgent,
    agentSettings: conversationAgentSettings,
    defaultTab: "categories",
  },
}

export const ExtractionEdit: Story = {
  decorators: [
    withRedux({
      state: mergeSeeds(
        seed.currentProject(project),
        seed.studio.documentTags(documentTags),
        seed.agents([extractionAgent], { currentId: extractionAgent.id }),
      ),
    }),
  ],
  args: {
    agent: extractionAgent,
    agentSettings: extractionAgentSettings,
  },
}

export const ConversationWithFillForm: Story = {
  decorators: [
    withRedux({
      state: mergeSeeds(
        seed.currentProject(project),
        seed.studio.documentTags(documentTags),
        seed.agents([fillFormAgent], { currentId: fillFormAgent.id }),
      ),
    }),
  ],
  args: {
    agent: fillFormAgent,
    agentSettings: fillFormAgentSettings,
  },
}

export const WithMcpServers: Story = {
  decorators: [
    withRedux({
      state: mergeSeeds(
        seed.currentProject(projectWithMcp),
        seed.studio.documentTags(documentTags),
        seed.studio.mcpServers(mcpServers),
        seed.agents([conversationAgent], { currentId: conversationAgent.id }),
      ),
    }),
  ],
  args: {
    agent: conversationAgent,
    agentSettings: { ...conversationAgentSettings, mcpServers: enabledMcpServers },
  },
}

export const ConversationWithFillFormAndMcpServers: Story = {
  decorators: [
    withRedux({
      state: mergeSeeds(
        seed.currentProject(projectWithMcp),
        seed.studio.documentTags(documentTags),
        seed.studio.mcpServers(mcpServers),
        seed.agents([fillFormAgent], { currentId: fillFormAgent.id }),
      ),
    }),
  ],
  args: {
    agent: fillFormAgent,
    agentSettings: { ...fillFormAgentSettings, mcpServers: enabledMcpServers },
  },
}
