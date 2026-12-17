import { DocumentsRagMode, ToolName } from "@bayes-platform/api-contracts"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
import { agentSettingsFactory } from "@/domains/agents/settings/agent.settings.factory"
import { addFeature } from "@/domains/organizations/organization.factory"
import type { StreamingLlmService } from "../../shared/agent-session-messages/streaming/streaming-llm.service"
import { agentSessionControllerTestSetup } from "./test-setup"

const getTestContext = agentSessionControllerTestSetup()

type AgentSessionScope = Parameters<
  StreamingLlmService["streamAgentResponse"]
>[0]["agentSessionScope"]

type BuildToolsArgs = {
  agentSessionScope: AgentSessionScope
  onExecute: () => void
}

const buildSessionStub = (sessionId: string): AgentSessionScope["session"] =>
  ({
    id: sessionId,
    traceId: sessionId,
    organizationId: "organization-id",
  }) as AgentSessionScope["session"]

const toolNames = (tools: { name: string }[] | undefined) => (tools ?? []).map((tool) => tool.name)

type BuildToolsAccessor = {
  buildTools: (args: BuildToolsArgs) => Promise<{
    toolDescriptions: Record<string, string>
    tools: { name: string }[] | undefined
    turnClassification?: {
      retrievedChunksRegistry?: unknown
      sessionMetadata?: {
        availableCategories: { name: string; description: string | null }[]
      }
    }
  }>
}

describe("buildTools", () => {
  it("should omit document retrieval when documentsRagMode is none", async () => {
    const { toolsService, testAgent, testAgentSettings, testOrganization, testProject } =
      getTestContext()
    const connectScope: RequiredConnectScope = {
      organizationId: testOrganization.id,
      projectId: testProject.id,
    }

    const { tools, turnClassification } = await (
      toolsService as unknown as BuildToolsAccessor
    ).buildTools({
      agentSessionScope: {
        agent: testAgent,
        agentSettings: { ...testAgentSettings, documentsRagMode: DocumentsRagMode.None },
        session: buildSessionStub("00000000-0000-4000-8000-000000000001"),
        connectScope,
      },
      onExecute: () => undefined,
    })

    expect(toolNames(tools)).not.toContain(ToolName.LookupKnowledgeBase)
    // No bookkeeping tool in the loop: session metadata is computed by the
    // post-turn classification, present on every conversation agent.
    expect(toolNames(tools)).not.toContain(ToolName.RecalculateConversationSessionMetadata)
    expect(turnClassification?.sessionMetadata).toBeDefined()
    expect(turnClassification?.retrievedChunksRegistry).toBeUndefined()
  })

  it("should expose document retrieval when documentsRagMode is all", async () => {
    const { toolsService, testAgent, testAgentSettings, testOrganization, testProject } =
      getTestContext()
    const connectScope: RequiredConnectScope = {
      organizationId: testOrganization.id,
      projectId: testProject.id,
    }

    const { tools } = await (toolsService as unknown as BuildToolsAccessor).buildTools({
      agentSessionScope: {
        agent: testAgent,
        agentSettings: { ...testAgentSettings, documentsRagMode: DocumentsRagMode.All },
        session: buildSessionStub("00000000-0000-4000-8000-000000000001"),
        connectScope,
      },
      onExecute: () => undefined,
    })

    expect(toolNames(tools)).toContain(ToolName.LookupKnowledgeBase)
    expect(toolNames(tools)).not.toContain(ToolName.RecalculateConversationSessionMetadata)
  })

  it("should expose document retrieval when documentsRagMode is tags", async () => {
    const { toolsService, testAgent, testAgentSettings, testOrganization, testProject } =
      getTestContext()
    const connectScope: RequiredConnectScope = {
      organizationId: testOrganization.id,
      projectId: testProject.id,
    }

    const { tools } = await (toolsService as unknown as BuildToolsAccessor).buildTools({
      agentSessionScope: {
        agent: testAgent,
        agentSettings: { ...testAgentSettings, documentsRagMode: DocumentsRagMode.Tags },
        session: buildSessionStub("00000000-0000-4000-8000-000000000001"),
        connectScope,
      },
      onExecute: () => undefined,
    })

    expect(toolNames(tools)).toContain(ToolName.LookupKnowledgeBase)
    expect(toolNames(tools)).not.toContain(ToolName.RecalculateConversationSessionMetadata)
  })

  it("hands the agent's categories to the post-turn classification", async () => {
    const {
      toolsService,
      service,
      testAgent,
      testAgentSettings,
      testOrganization,
      testProject,
      testUser,
      agentSessionCategoryRepository,
      agentRepository,
      repositories,
    } = getTestContext()
    const connectScope: RequiredConnectScope = {
      organizationId: testOrganization.id,
      projectId: testProject.id,
    }

    await agentSessionCategoryRepository.save(
      agentSessionCategoryRepository.create({
        agentId: testAgent.id,
        name: "billing",
      }),
    )
    // A category linked to a project category takes its description.
    const projectCategory = await repositories.projectAgentSessionCategoryRepository.save({
      projectId: testProject.id,
      name: "support",
      description: "The user asks for help with the product.",
    })
    await agentSessionCategoryRepository.save(
      agentSessionCategoryRepository.create({
        agentId: testAgent.id,
        projectAgentSessionCategoryId: projectCategory.id,
        name: "support",
      }),
    )

    const session = await service.createSession({
      connectScope,
      agentSettingsId: testAgentSettings.id,
      userId: testUser.id,
      type: "playground",
    })

    //reload agent object to load new associated categories
    const agent = await agentRepository.findOne({
      where: { id: testAgent.id },
      relations: ["sessionCategories"],
    })
    if (!agent) throw new Error("Agent not found")

    const { tools, turnClassification } = await (
      toolsService as unknown as BuildToolsAccessor
    ).buildTools({
      agentSessionScope: {
        agent: agent,
        agentSettings: { ...testAgentSettings, documentsRagMode: DocumentsRagMode.None },
        session,
        connectScope,
      },
      onExecute: () => undefined,
    })

    // The legacy tool name only survives in execution logs.
    expect(toolNames(tools)).not.toContain(ToolName.RecalculateConversationSessionMetadata)
    expect(turnClassification?.sessionMetadata?.availableCategories).toEqual([
      { name: "billing", description: null },
      { name: "support", description: "The user asks for help with the product." },
    ])
  })

  it("should omit configured sub-agent tools when orchestration feature is disabled", async () => {
    const {
      agentRepository,
      agentSettingsRepository,
      agentSubAgentRepository,
      toolsService,
      testAgent,
      testAgentSettings,
      testOrganization,
      testProject,
    } = getTestContext()
    const connectScope: RequiredConnectScope = {
      organizationId: testOrganization.id,
      projectId: testProject.id,
    }
    const childAgent = await agentRepository.save(
      agentRepository.create({
        organizationId: testOrganization.id,
        projectId: testProject.id,
        name: "Benefits Specialist",
        type: "conversation",
      }),
    )
    await agentSettingsRepository.save(
      agentSettingsRepository.create({
        organizationId: testOrganization.id,
        projectId: testProject.id,
        agentId: childAgent.id,
        instructions: "Answer benefits questions",
        model: testAgentSettings.model,
        deletedTemperature: testAgentSettings.deletedTemperature,
        providerOptions: testAgentSettings.providerOptions,
        documentsRagMode: DocumentsRagMode.None,
        embeddingModel: testAgentSettings.embeddingModel,
        revision: 1,
        isProduction: true,
      }),
    )
    await agentSubAgentRepository.save(
      agentSubAgentRepository.create({
        parentAgentId: testAgent.id,
        childAgentId: childAgent.id,
        toolName: "benefits_specialist",
        description: "Answer benefit eligibility questions.",
        enabled: true,
      }),
    )

    const { tools, toolDescriptions } = await (
      toolsService as unknown as BuildToolsAccessor
    ).buildTools({
      agentSessionScope: {
        agent: testAgent,
        agentSettings: { ...testAgentSettings, documentsRagMode: DocumentsRagMode.None },
        session: buildSessionStub("00000000-0000-4000-8000-000000000001"),
        connectScope,
      },
      onExecute: () => undefined,
    })

    expect(toolNames(tools)).not.toContain("benefits_specialist")
    expect(toolDescriptions.benefits_specialist).toBeUndefined()
  })

  it("should expose enabled sub-agent tools when orchestration feature is enabled", async () => {
    const {
      agentRepository,
      agentSettingsRepository,
      agentSubAgentRepository,
      featureFlagRepository,
      toolsService,
      testAgent,
      testAgentSettings,
      testOrganization,
      testProject,
    } = getTestContext()
    const connectScope: RequiredConnectScope = {
      organizationId: testOrganization.id,
      projectId: testProject.id,
    }
    await addFeature({
      featureFlagRepository,
      projectId: testProject.id,
      featureFlagKey: "agent-orchestration",
    })
    const childAgent = await agentRepository.save(
      agentRepository.create({
        organizationId: testOrganization.id,
        projectId: testProject.id,
        name: "Benefits Specialist",
        type: "conversation",
      }),
    )
    const _childAgentSettings = await agentSettingsRepository.save(
      agentSettingsRepository.create(
        agentSettingsFactory
          .production()
          .transient({ organization: testOrganization, project: testProject, agent: childAgent })
          .build({
            instructions: "Answer benefits questions",
            documentsRagMode: DocumentsRagMode.None,
            outputJsonSchema: { type: "object", properties: { fullName: { type: "string" } } },
          }),
      ),
    )
    await agentSubAgentRepository.save(
      agentSubAgentRepository.create({
        parentAgentId: testAgent.id,
        childAgentId: childAgent.id,
        toolName: "benefits_specialist",
        description: "Answer benefit eligibility questions.",
        enabled: true,
      }),
    )

    const { tools, toolDescriptions } = await (
      toolsService as unknown as BuildToolsAccessor
    ).buildTools({
      agentSessionScope: {
        agent: testAgent,
        agentSettings: { ...testAgentSettings, documentsRagMode: DocumentsRagMode.None },
        session: buildSessionStub("00000000-0000-4000-8000-000000000001"),
        connectScope,
      },
      onExecute: () => undefined,
    })

    expect(toolNames(tools)).toContain("benefits_specialist")
    expect(toolDescriptions.benefits_specialist).toBe("Answer benefit eligibility questions.")
  })

  it("should only expose the sub-agents that have a revision in production", async () => {
    const {
      agentRepository,
      agentSettingsRepository,
      agentSubAgentRepository,
      featureFlagRepository,
      toolsService,
      testAgent,
      testAgentSettings,
      testOrganization,
      testProject,
    } = getTestContext()
    const connectScope: RequiredConnectScope = {
      organizationId: testOrganization.id,
      projectId: testProject.id,
    }
    await addFeature({
      featureFlagRepository,
      projectId: testProject.id,
      featureFlagKey: "agent-orchestration",
    })
    const scope = { organization: testOrganization, project: testProject }
    // A child in production, a fresh copy with only a draft, and a child whose only saved
    // revision was archived under a draft.
    const children = [
      { toolName: "published_helper", revisions: [{ revision: 1, isProduction: true }] },
      { toolName: "draft_copy", revisions: [{ revision: 1, isDraft: true }] },
      {
        toolName: "archived_helper",
        revisions: [
          { revision: 1, isArchived: true },
          { revision: 2, isDraft: true },
        ],
      },
    ]
    for (const child of children) {
      const childAgent = await agentRepository.save(
        agentRepository.create({
          organizationId: testOrganization.id,
          projectId: testProject.id,
          name: child.toolName,
          type: "conversation",
        }),
      )
      await agentSettingsRepository.save(
        child.revisions.map((revision) =>
          agentSettingsFactory.transient({ ...scope, agent: childAgent }).build(revision),
        ),
      )
      await agentSubAgentRepository.save(
        agentSubAgentRepository.create({
          parentAgentId: testAgent.id,
          childAgentId: childAgent.id,
          toolName: child.toolName,
          description: `Ask ${child.toolName}.`,
          enabled: true,
        }),
      )
    }

    const { tools, toolDescriptions } = await (
      toolsService as unknown as BuildToolsAccessor
    ).buildTools({
      agentSessionScope: {
        agent: testAgent,
        agentSettings: { ...testAgentSettings, documentsRagMode: DocumentsRagMode.None },
        session: buildSessionStub("00000000-0000-4000-8000-000000000002"),
        connectScope,
      },
      onExecute: () => undefined,
    })

    expect(toolNames(tools)).toContain("published_helper")
    expect(toolNames(tools)).not.toContain("draft_copy")
    expect(toolNames(tools)).not.toContain("archived_helper")
    expect(
      Object.keys(toolDescriptions).filter((toolName) => toolName.endsWith("_helper")),
    ).toEqual(["published_helper"])
  })
})
