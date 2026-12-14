import { ProjectAgentSessionCategory } from "@/domains/agents/session-categories/project-agent-session-category.entity"
import { ProjectAgentSessionCategoryRevision } from "@/domains/agents/session-categories/project-agent-session-category-revision.entity"
import { agentSessionControllerTestSetup } from "./test-setup"

const getTestContext = agentSessionControllerTestSetup()

describe("recalculateSessionMetadataFromMessages", () => {
  it("should keep only categories selected by the tool and return nullable title", async () => {
    const {
      service,
      testAgent,
      testAgentSettings,
      testOrganization,
      testProject,
      testUser,
      agentSessionCategoryRepository,
      conversationAgentSessionCategoryRepository,
    } = getTestContext()

    const connectScope = {
      organizationId: testOrganization.id,
      projectId: testProject.id,
    }

    const session = await service.createSession({
      connectScope,
      agentSettingsId: testAgentSettings.id,
      userId: testUser.id,
      type: "playground",
    })

    const billingCategory = await agentSessionCategoryRepository.save(
      agentSessionCategoryRepository.create({
        agentId: testAgent.id,
        name: "billing support",
      }),
    )
    await agentSessionCategoryRepository.save(
      agentSessionCategoryRepository.create({
        agentId: testAgent.id,
        name: "technical bug",
      }),
    )

    const result = await service.recalculateSessionMetadataFromMessages({
      connectScope,
      sessionId: session.id,
      selectedCategoryNames: ["billing support", "does-not-exist"],
      suggestedTitle: null,
    })

    expect(result.suggestedTitle).toBeNull()
    expect(result.selectedCategoryNames).toEqual(["billing support"])

    const sessionCategories = await conversationAgentSessionCategoryRepository.find({
      where: { conversationAgentSessionId: session.id },
    })
    const updatedSession = await service.findById({
      id: session.id,
      connectScope,
    })

    expect(sessionCategories).toHaveLength(1)
    expect(sessionCategories[0]?.agentSessionCategoryId).toBe(billingCategory.id)
    expect(sessionCategories[0]?.projectAgentSessionCategoryRevisionId).toBeNull()
    expect(updatedSession?.title).toBeNull()
  })

  it("should keep the revision of the project category the conversation was classified with", async () => {
    const {
      service,
      testAgent,
      testAgentSettings,
      testOrganization,
      testProject,
      testUser,
      agentSessionCategoryRepository,
      conversationAgentSessionCategoryRepository,
    } = getTestContext()
    const connectScope = { organizationId: testOrganization.id, projectId: testProject.id }
    const session = await service.createSession({
      connectScope,
      agentSettingsId: testAgentSettings.id,
      userId: testUser.id,
      type: "playground",
    })
    const projectCategoryRepository = agentSessionCategoryRepository.manager.getRepository(
      ProjectAgentSessionCategory,
    )
    const projectCategory = await projectCategoryRepository.save(
      projectCategoryRepository.create({ projectId: testProject.id, name: "Billing", revision: 2 }),
    )
    const revisionRepository = agentSessionCategoryRepository.manager.getRepository(
      ProjectAgentSessionCategoryRevision,
    )
    const [, currentRevision] = await revisionRepository.save(
      [1, 2].map((revision) =>
        revisionRepository.create({
          projectAgentSessionCategoryId: projectCategory.id,
          revision,
          name: "Billing",
          description: revision === 2 ? "The user asks about an amount." : null,
        }),
      ),
    )
    await agentSessionCategoryRepository.save(
      agentSessionCategoryRepository.create({
        agentId: testAgent.id,
        projectAgentSessionCategoryId: projectCategory.id,
        name: projectCategory.name,
      }),
    )

    await service.recalculateSessionMetadataFromMessages({
      connectScope,
      sessionId: session.id,
      selectedCategoryNames: ["Billing"],
      suggestedTitle: null,
    })

    const sessionCategories = await conversationAgentSessionCategoryRepository.find({
      where: { conversationAgentSessionId: session.id },
    })
    expect(sessionCategories).toHaveLength(1)
    expect(sessionCategories[0]?.projectAgentSessionCategoryRevisionId).toBe(currentRevision?.id)
  })

  it("should persist suggested title when provided", async () => {
    const { service, testAgentSettings, testOrganization, testProject, testUser } = getTestContext()

    const connectScope = {
      organizationId: testOrganization.id,
      projectId: testProject.id,
    }

    const session = await service.createSession({
      connectScope,
      agentSettingsId: testAgentSettings.id,
      userId: testUser.id,
      type: "playground",
    })

    const result = await service.recalculateSessionMetadataFromMessages({
      connectScope,
      sessionId: session.id,
      selectedCategoryNames: [],
      suggestedTitle: "  Billing follow-up  ",
    })

    const updatedSession = await service.findById({
      id: session.id,
      connectScope,
    })

    expect(result.suggestedTitle).toBe("Billing follow-up")
    expect(updatedSession?.title).toBe("Billing follow-up")
  })
})
