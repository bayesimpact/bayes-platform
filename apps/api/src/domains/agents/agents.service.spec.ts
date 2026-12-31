import { AgentModel } from "@bayes-platform/api-contracts"
import { afterAll } from "@jest/globals"
import { BadRequestException, UnprocessableEntityException } from "@nestjs/common"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import { agentFactory } from "@/domains/agents/agent.factory"
import { grantConversationReview } from "@/domains/agents/conversation-reviewers/agent-conversation-reviewer.factory"
import { DocumentTag } from "@/domains/documents/tags/document-tag.entity"
import { documentTagFactory } from "@/domains/documents/tags/document-tag.factory"
import {
  createOrganizationWithAgent,
  createOrganizationWithProject,
} from "@/domains/organizations/organization.factory"
import { addUserToProject } from "@/domains/projects/memberships/project-membership.factory"
import { AGENT_ROLE_PERMISSIONS } from "@/domains/rbac/rbac.constants"
import { userFactory } from "@/domains/users/user.factory"
import { AgentsModule } from "./agents.module"
import { AgentsService } from "./agents.service"
import { addUserToAgent } from "./memberships/agent-membership.factory"
import { AgentSettingsService } from "./settings/agent-settings.service"

describe("AgentsService", () => {
  let service: AgentsService
  let agentSettingsService: AgentSettingsService
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({
      additionalImports: [AgentsModule],
    })
    service = setup.module.get<AgentsService>(AgentsService)
    agentSettingsService = setup.module.get<AgentSettingsService>(AgentSettingsService)
    repositories = setup.getAllRepositories()
  })

  afterAll(async () => {
    await teardownE2eTestDatabase(setup)
  })

  beforeEach(async () => {
    await clearTestDatabase(setup.dataSource)
  })

  describe("createAgent", () => {
    it("should create an Agent", async () => {
      const { organization, project, user } = await createOrganizationWithProject(repositories)

      const { agent, agentSettings } = await service.createAgent({
        connectScope: {
          organizationId: organization.id,
          projectId: project.id,
        },
        fields: {
          type: "conversation",
          name: "My Template",
          instructions: "This is a default prompt",
          model: AgentModel.Gemini35Flash,
        },
        userId: user.id,
      })

      // Assert
      expect(agent.name).toBe("My Template")
      expect(agent.projectId).toBe(project.id)
      expect(agent.id).toBeDefined()

      expect(agentSettings).toBeDefined()
      expect(agentSettings?.instructions).toBe("This is a default prompt")

      const savedTemplate = await repositories.agentRepository.findOne({
        where: { id: agent.id },
      })
      expect(savedTemplate).not.toBeNull()
      expect(savedTemplate?.name).toBe("My Template")
    })

    it("should create admin agent memberships for existing project admins and owners", async () => {
      const { organization, project, user } = await createOrganizationWithProject(repositories)

      // Add a second user as a project admin
      const adminUser = userFactory.build({ email: "admin@example.com" })
      await repositories.userRepository.save(adminUser)
      await addUserToProject({
        repositories,
        project,
        user: adminUser,
        membership: { roleKeys: ["project_admin"] },
      })

      // Add a third user as a project member (should NOT get agent membership)
      const memberUser = userFactory.build({ email: "member@example.com" })
      await repositories.userRepository.save(memberUser)
      await addUserToProject({
        repositories,
        project,
        user: memberUser,
        membership: { roleKeys: ["project_member"] },
      })

      const { agent } = await service.createAgent({
        connectScope: {
          organizationId: organization.id,
          projectId: project.id,
        },
        fields: {
          type: "conversation",
          name: "New Agent",
          instructions: "Prompt",
          model: AgentModel.Gemini35Flash,
        },
        userId: user.id,
      })

      const memberships = await repositories.roleGrantRepository.find({
        where: { resourceType: "agent", resourceId: agent.id },
        relations: { rbacRole: true },
      })

      // Owner (creator) + admin = 2 memberships
      expect(memberships).toHaveLength(2)

      const ownerMembership = memberships.find((membership) => membership.userId === user.id)
      expect(ownerMembership).toBeDefined()
      expect(ownerMembership?.rbacRole?.key).toBe("agent_owner")

      const adminMembership = memberships.find((membership) => membership.userId === adminUser.id)
      expect(adminMembership).toBeDefined()
      expect(adminMembership?.rbacRole?.key).toBe("agent_admin")

      // Member should NOT have an agent membership
      const memberMembership = memberships.find((membership) => membership.userId === memberUser.id)
      expect(memberMembership).toBeUndefined()
    })

    it("should throw UnprocessableEntityException when name is less than 3 characters", async () => {
      const { organization, project, user } = await createOrganizationWithProject(repositories)

      const createWrongfulAgent = async () =>
        service.createAgent({
          connectScope: {
            organizationId: organization.id,
            projectId: project.id,
          },
          fields: {
            type: "conversation",
            name: "AB",
            instructions: "Prompt",
            model: AgentModel.Gemini35Flash,
          },
          userId: user.id,
        })

      // Act & Assert
      await expect(createWrongfulAgent()).rejects.toThrow(UnprocessableEntityException)
      await expect(createWrongfulAgent()).rejects.toThrow(
        "Agent name must be at least 3 characters long",
      )
    })

    it("should default to conversation type", async () => {
      const { organization, project, user } = await createOrganizationWithProject(repositories)

      const { agent } = await service.createAgent({
        connectScope: {
          organizationId: organization.id,
          projectId: project.id,
        },
        fields: {
          type: "conversation",
          name: "Conversation Agent",
          instructions: "This is a default prompt",
          model: AgentModel.Gemini35Flash,
        },
        userId: user.id,
      })

      expect(agent.type).toBe("conversation")
    })

    it("should persist greetingMessage when provided", async () => {
      const { organization, project, user } = await createOrganizationWithProject(repositories)

      const { agentSettings } = await service.createAgent({
        connectScope: { organizationId: organization.id, projectId: project.id },
        fields: {
          type: "conversation",
          name: "Greeter Agent",
          instructions: "Prompt",
          greetingMessage: "Hi! How can I help you today?",
          model: AgentModel.Gemini35Flash,
        },
        userId: user.id,
      })
      expect(agentSettings).toBeDefined()
      expect(agentSettings?.greetingMessage).toBe("Hi! How can I help you today?")
    })

    it("should default greetingMessage to null when not provided", async () => {
      const { organization, project, user } = await createOrganizationWithProject(repositories)

      const { agentSettings } = await service.createAgent({
        connectScope: { organizationId: organization.id, projectId: project.id },
        fields: {
          type: "conversation",
          name: "Silent Agent",
          instructions: "Prompt",
          model: AgentModel.Gemini35Flash,
        },
        userId: user.id,
      })

      expect(agentSettings).toBeDefined()
      expect(agentSettings?.greetingMessage).toBeNull()
    })

    it("should normalize empty greetingMessage to null", async () => {
      const { organization, project, user } = await createOrganizationWithProject(repositories)

      const { agentSettings } = await service.createAgent({
        connectScope: { organizationId: organization.id, projectId: project.id },
        fields: {
          type: "conversation",
          name: "Whitespace Agent",
          instructions: "Prompt",
          greetingMessage: "   ",
          model: AgentModel.Gemini35Flash,
        },
        userId: user.id,
      })
      expect(agentSettings).toBeDefined()
      expect(agentSettings?.greetingMessage).toBeNull()
    })

    it("gives an extraction agent created without a schema the example schema", async () => {
      const { organization, project, user } = await createOrganizationWithProject(repositories)

      const { agentSettings } = await service.createAgent({
        connectScope: {
          organizationId: organization.id,
          projectId: project.id,
        },
        fields: {
          name: "Extraction Agent",
          instructions: "This is a default prompt",
          model: AgentModel.Gemini35Flash,
          type: "extraction",
        },
        userId: user.id,
      })

      expect(agentSettings.isDraft).toBe(true)
      expect(agentSettings.instructions).toBe("This is a default prompt")
      expect(agentSettings.outputJsonSchema).toMatchObject({ type: "object" })
    })

    it("creates a form agent as a conversation agent with the fillForm tool and an example form", async () => {
      const { organization, project, user } = await createOrganizationWithProject(repositories)

      const { agent, agentSettings } = await service.createAgent({
        connectScope: { organizationId: organization.id, projectId: project.id },
        fields: { name: "Form Agent", type: "form" },
        userId: user.id,
      })

      expect(agent.type).toBe("conversation")
      expect(agentSettings.fillFormEnabled).toBe(true)
      expect(agentSettings.instructions).toContain("fill out the form")
      expect(agentSettings.outputJsonSchema).toMatchObject({ required: ["country", "language"] })
    })

    it("gives a new agent every session category of its project", async () => {
      const { organization, project, user } = await createOrganizationWithProject(repositories)
      const [billing, support] = await repositories.projectAgentSessionCategoryRepository.save([
        repositories.projectAgentSessionCategoryRepository.create({
          projectId: project.id,
          name: "Billing",
        }),
        repositories.projectAgentSessionCategoryRepository.create({
          projectId: project.id,
          name: "Support",
        }),
      ])

      const { agent } = await service.createAgent({
        connectScope: { organizationId: organization.id, projectId: project.id },
        fields: { name: "Categorized Agent", type: "conversation" },
        userId: user.id,
      })

      const agentCategories = await repositories.agentSessionCategoryRepository.find({
        where: { agentId: agent.id },
        order: { name: "ASC" },
      })
      expect(agentCategories.map((category) => category.projectAgentSessionCategoryId)).toEqual([
        billing?.id,
        support?.id,
      ])
    })

    it("rejects a model the workspace has not enabled", async () => {
      const { organization, project, user } = await createOrganizationWithProject(repositories)

      await expect(
        service.createAgent({
          connectScope: { organizationId: organization.id, projectId: project.id },
          fields: { name: "Gemma Agent", type: "conversation", model: AgentModel.Gemma4_26B },
          userId: user.id,
        }),
      ).rejects.toThrow(BadRequestException)
      expect(await repositories.agentRepository.count()).toBe(0)
    })

    it("rejects a model past its deprecation date", async () => {
      const { organization, project, user } = await createOrganizationWithProject(repositories)

      // Gemini 2.5 was deprecated on 2026-09-30.
      await expect(
        service.createAgent({
          connectScope: { organizationId: organization.id, projectId: project.id },
          fields: { name: "Old Agent", type: "conversation", model: AgentModel.Gemini25Flash },
          userId: user.id,
        }),
      ).rejects.toThrow("Model gemini-2.5-flash is no longer available")
    })
  })

  describe("listAgents", () => {
    it("should return Agents for a project", async () => {
      const { organization, project, user } = await createOrganizationWithProject(repositories)

      const agent1 = agentFactory.transient({ organization, project }).build({
        name: "Template 1",
      })
      const agent2 = agentFactory.transient({ organization, project }).build({
        name: "Template 2",
      })
      await repositories.agentRepository.save([agent1, agent2])
      await addUserToAgent({ repositories, agent: agent1, user })
      await addUserToAgent({ repositories, agent: agent2, user })
      // Act
      const result = await service.listAgents({
        connectScope: {
          organizationId: organization.id,
          projectId: project.id,
        },
        userId: user.id,
      })

      // Assert
      expect(result.agents.map((agent) => agent.name)).toEqual(["Template 1", "Template 2"])
      expect(result.permissionsByAgentId.get(agent1.id)).toContain("agent.read")
    })

    it("should load the document tags but not the categories of every conversation", async () => {
      const { organization, project, user, agent, conversationAgentSession } =
        await createOrganizationWithAgent(repositories, { withLiveConversationAgentSession: true })
      const documentTag = documentTagFactory.transient({ organization, project }).build()
      await setup.getRepository(DocumentTag).save(documentTag)
      await repositories.agentRepository.save({ id: agent.id, documentTags: [documentTag] })
      const sessionCategory = await repositories.agentSessionCategoryRepository.save({
        agentId: agent.id,
        name: "Support",
      })
      await repositories.conversationAgentSessionCategoryRepository.save({
        conversationAgentSessionId: conversationAgentSession!.id,
        agentSessionCategoryId: sessionCategory.id,
      })

      const result = await service.listAgents({
        connectScope: { organizationId: organization.id, projectId: project.id },
        userId: user.id,
      })

      const [listedAgent] = result.agents
      expect(listedAgent?.id).toBe(agent.id)
      expect(listedAgent?.documentTags.map((tag) => tag.id)).toEqual([documentTag.id])
      expect(listedAgent?.sessionCategories).toBeUndefined()
    })

    it("should leave out agents the user only reviews conversations of", async () => {
      const { organization, project, agent } = await createOrganizationWithAgent(repositories)
      const memberUser = await repositories.userRepository.save(userFactory.build())
      await addUserToProject({
        repositories,
        project,
        user: memberUser,
        membership: { roleKeys: ["project_member"] },
      })
      await grantConversationReview({ repositories, user: memberUser, agent })

      const result = await service.listAgents({
        connectScope: { organizationId: organization.id, projectId: project.id },
        userId: memberUser.id,
      })

      expect(result.agents).toEqual([])
    })

    it("should return an agent member's agent with read and live session permissions only", async () => {
      const { organization, project, agent } = await createOrganizationWithAgent(repositories)
      const memberUser = await repositories.userRepository.save(userFactory.build())
      await addUserToProject({
        repositories,
        project,
        user: memberUser,
        membership: { roleKeys: ["project_member"] },
      })
      await addUserToAgent({
        repositories,
        agent,
        user: memberUser,
        membership: { roleKeys: ["agent_member"] },
      })

      const result = await service.listAgents({
        connectScope: { organizationId: organization.id, projectId: project.id },
        userId: memberUser.id,
      })

      expect(result.agents.map(({ id }) => id)).toEqual([agent.id])
      expect(result.permissionsByAgentId.get(agent.id)?.sort()).toEqual(
        [...AGENT_ROLE_PERMISSIONS.agent_member].sort(),
      )
      expect(result.permissionsByAgentId.get(agent.id)).not.toContain("agent.update")
    })

    it("should return empty array when project has no Agents", async () => {
      const { organization, project, user } = await createOrganizationWithProject(repositories)

      // Act
      const result = await service.listAgents({
        connectScope: { organizationId: organization.id, projectId: project.id },
        userId: user.id,
      })

      // Assert
      expect(result.agents).toEqual([])
    })

    it("should return Agents ordered by name DESC", async () => {
      const { organization, project, user } = await createOrganizationWithProject(repositories)

      const agent1 = agentFactory.transient({ organization, project }).build({
        name: "Second Template",
      })
      const agent2 = agentFactory.transient({ organization, project }).build({
        name: "First Template",
        createdAt: new Date("2024-01-02"),
      })
      await repositories.agentRepository.save([agent1, agent2])
      await addUserToAgent({ repositories, agent: agent1, user })
      await addUserToAgent({ repositories, agent: agent2, user })
      // Act
      const result = await service.listAgents({
        connectScope: { organizationId: organization.id, projectId: project.id },
        userId: user.id,
      })

      // Assert
      expect(result.agents).toHaveLength(2)
      const [first, second] = result.agents
      expect(first!.name).toBe("First Template")
      expect(second!.name).toBe("Second Template")
    })
  })

  describe("updateAgentName", () => {
    it("should update an Agent name and leave its settings untouched", async () => {
      const { organization, project, agent, agentSettings } =
        await createOrganizationWithAgent(repositories)

      const isUpdated = await service.updateAgentName({
        connectScope: { organizationId: organization.id, projectId: project.id },
        agentId: agent.id,
        name: "Updated Template",
      })

      expect(isUpdated).toBeTruthy()

      const updatedAgent = await repositories.agentRepository.findOne({
        where: { id: agent.id },
      })
      expect(updatedAgent?.name).toBe("Updated Template")

      // Renaming an agent must not create a new settings revision.
      const lastAgentSettings = await agentSettingsService.getLatest({
        connectScope: { organizationId: organization.id, projectId: project.id },
        agentId: agent.id,
      })
      expect(lastAgentSettings.revision).toBe(agentSettings.revision)
      expect(lastAgentSettings.isDraft).toBeFalsy()
    })

    it("should throw UnprocessableEntityException when name is less than 3 characters", async () => {
      const { organization, project, agent } = await createOrganizationWithAgent(repositories)

      const updateWithTooShortName = async () =>
        service.updateAgentName({
          connectScope: { organizationId: organization.id, projectId: project.id },
          agentId: agent.id,
          name: "AB",
        })

      await expect(updateWithTooShortName()).rejects.toThrow(UnprocessableEntityException)
      await expect(updateWithTooShortName()).rejects.toThrow(
        "Agent name must be at least 3 characters long",
      )
    })
  })

  describe("deleteAgent", () => {
    it("should delete an Agent", async () => {
      const { agent } = await createOrganizationWithAgent(repositories)

      await service.deleteAgent(agent)

      const deletedAgent = await repositories.agentRepository.findOne({
        where: { id: agent.id },
      })
      expect(deletedAgent).toBeNull()

      const deletedAgentSettings = await repositories.agentSettingsRepository.find({
        where: { id: agent.id },
      })
      expect(deletedAgentSettings).toBeDefined()
      expect(deletedAgentSettings.length).toBe(0)
    })

    it("should soft-delete agent memberships when deleting an agent", async () => {
      const { agent, user } = await createOrganizationWithAgent(repositories)
      await grantConversationReview({ repositories, user, agent })

      await service.deleteAgent(agent)

      const activeMemberships = await repositories.roleGrantRepository.find({
        where: { resourceType: "agent", resourceId: agent.id },
      })
      expect(activeMemberships).toHaveLength(0)

      const softDeletedMemberships = await repositories.roleGrantRepository.find({
        where: { resourceType: "agent", resourceId: agent.id },
        withDeleted: true,
      })
      // the owner row and the conversation review grant
      expect(softDeletedMemberships).toHaveLength(2)
      expect(softDeletedMemberships.every((membership) => membership.deletedAt !== null)).toBe(true)
    })
  })
})
