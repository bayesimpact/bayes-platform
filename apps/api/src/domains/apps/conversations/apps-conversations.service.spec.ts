import { randomUUID } from "node:crypto"
import { Logger, NotFoundException } from "@nestjs/common"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import { agentFactory } from "@/domains/agents/agent.factory"
import { createOrganizationWithAgent } from "@/domains/organizations/organization.factory"
import { RbacModule } from "@/domains/rbac/rbac.module"
import { AISDKMockProvider } from "@/external/llm/ai-sdk/providers/ai-sdk-mock.provider"
import { ensureRbacCatalog } from "../../../../test/rbac-test.helpers"
import { appInstallationFactory } from "../app-installation.factory"
import { appManifestFactory } from "../app-manifest.factory"
import { AppsModule } from "../apps.module"
import { AppsConversationsService } from "./apps-conversations.service"

describe("AppsConversationsService", () => {
  let service: AppsConversationsService
  let repositories: AllRepositories
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({ additionalImports: [AppsModule, RbacModule] })
    await ensureRbacCatalog(setup.module)
    repositories = setup.getAllRepositories()
  })

  afterAll(async () => {
    await teardownE2eTestDatabase(setup)
  })

  beforeEach(async () => {
    await clearTestDatabase(setup.dataSource)
    service = setup.module.get(AppsConversationsService)
  })

  afterEach(() => jest.restoreAllMocks())

  const createContext = async () => {
    const context = await createOrganizationWithAgent(repositories)
    const manifest = await repositories.appManifestRepository.save(appManifestFactory.build())
    const installation = await repositories.appInstallationRepository.save(
      appInstallationFactory.build({ appManifestId: manifest.id, projectId: context.project.id }),
    )
    const connectScope = {
      organizationId: context.organization.id,
      projectId: context.project.id,
    }
    return { ...context, installation, connectScope }
  }

  it("lists the conversation agents the caller can read in the project", async () => {
    const { organization, project, agent, user, connectScope } = await createContext()
    await repositories.agentRepository.save(
      agentFactory.transient({ organization, project }).build({ type: "extraction" }),
    )

    const agents = await service.listAgents({ userId: user.id, connectScope })

    expect(agents.map((listedAgent) => listedAgent.id)).toEqual([agent.id])
  })

  it("opens a conversation tied to the installation and answers it", async () => {
    const { agent, installation, connectScope } = await createContext()

    const conversation = await service.createConversation({
      connectScope,
      appInstallationId: installation.id,
      agentId: agent.id,
      externalUserId: "hashed-sender-1",
    })
    expect(conversation.appInstallationId).toBe(installation.id)
    const stored = await repositories.publicAgentSessionRepository.findOneByOrFail({
      id: conversation.id,
    })
    expect(stored.embedConfigId).toBeNull()

    const reply = await service.sendMessage({
      connectScope,
      appInstallationId: installation.id,
      agentId: agent.id,
      conversationId: conversation.id,
      content: "Hello",
    })
    expect(reply.content).toBe("Hello, I'm the stream default mock value!")
  })

  it("opens a counters-only conversation in a project that keeps counters only", async () => {
    const { project, agent, installation, connectScope } = await createContext()
    await repositories.projectRepository.update(project.id, {
      conversationStorage: "counters_only",
    })

    const conversation = await service.createConversation({
      connectScope,
      appInstallationId: installation.id,
      agentId: agent.id,
      externalUserId: "hashed-sender-1",
    })

    const stored = await repositories.publicAgentSessionRepository.findOneByOrFail({
      id: conversation.id,
    })
    expect(stored.countersOnly).toBe(true)
  })

  it("logs a failed reply without the words of the provider, for a counters-only conversation", async () => {
    const { project, agent, installation, connectScope } = await createContext()
    const logged: string[] = []
    jest.spyOn(Logger.prototype, "error").mockImplementation((...entries: unknown[]) => {
      logged.push(entries.map((entry) => JSON.stringify(entry)).join(" "))
    })
    const failReply = async () => {
      const conversation = await service.createConversation({
        connectScope,
        appInstallationId: installation.id,
        agentId: agent.id,
        externalUserId: "hashed-sender-1",
      })
      const mockProvider = setup.module.get(AISDKMockProvider)
      mockProvider.resetMock()
      mockProvider.addErrorTurn(agent.id, new Error("cannot read: I am Zephyrine"))
      await expect(
        service.sendMessage({
          connectScope,
          appInstallationId: installation.id,
          agentId: agent.id,
          conversationId: conversation.id,
          content: "I am Zephyrine",
        }),
      ).rejects.toThrow("The agent could not answer")
      return logged.splice(0).join("\n")
    }

    expect(await failReply()).toContain("Zephyrine")

    await repositories.projectRepository.update(project.id, {
      conversationStorage: "counters_only",
    })
    const countersOnlyLog = await failReply()
    expect(countersOnlyLog).toContain("failed")
    expect(countersOnlyLog).not.toContain("Zephyrine")
  })

  it("refuses a message once the retention purge emptied the conversation, and stores nothing", async () => {
    const { project, agent, installation, connectScope } = await createContext()
    expect(project.conversationStorage).toBe("keep")
    const conversation = await service.createConversation({
      connectScope,
      appInstallationId: installation.id,
      agentId: agent.id,
      externalUserId: "hashed-sender-1",
    })
    await repositories.publicAgentSessionRepository.update(conversation.id, {
      purgedAt: new Date(),
    })

    await expect(
      service.sendMessage({
        connectScope,
        appInstallationId: installation.id,
        agentId: agent.id,
        conversationId: conversation.id,
        content: "Hello",
      }),
    ).rejects.toMatchObject({ response: { statusCode: 410, code: "SESSION_EXPIRED" } })

    // The sweep skips a purged session: a text written here would never be erased.
    expect(await repositories.agentMessageRepository.countBy({ sessionId: conversation.id })).toBe(
      0,
    )
  })

  it("does not find an unknown agent or another installation's conversation", async () => {
    const { agent, installation, connectScope } = await createContext()

    await expect(
      service.createConversation({
        connectScope,
        appInstallationId: installation.id,
        agentId: randomUUID(),
        externalUserId: "hashed-sender-1",
      }),
    ).rejects.toBeInstanceOf(NotFoundException)

    const conversation = await service.createConversation({
      connectScope,
      appInstallationId: installation.id,
      agentId: agent.id,
      externalUserId: "hashed-sender-1",
    })
    await expect(
      service.sendMessage({
        connectScope,
        appInstallationId: randomUUID(),
        agentId: agent.id,
        conversationId: conversation.id,
        content: "Hello",
      }),
    ).rejects.toBeInstanceOf(NotFoundException)
  })
})
