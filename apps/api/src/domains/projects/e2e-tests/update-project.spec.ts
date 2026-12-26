import { ProjectsRoutes, type UpdateProjectRequestDto } from "@bayes-platform/api-contracts"
import type { INestApplication } from "@nestjs/common"
import type { App } from "supertest/types"
import { bindExpectActivityCreated } from "@/common/test/activity-test.helpers"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import { removeNullish } from "@/common/utils/remove-nullish"
import {
  createOrganizationWithAgent,
  createOrganizationWithProject,
} from "@/domains/organizations/organization.factory"
import { agentEmbedConfigFactory } from "@/domains/public-chat/agent-embed-configs/agent-embed-config.factory"
import { publicAgentSessionFactory } from "@/domains/public-chat/public-agent-sessions/public-agent-session.factory"
import { setupUserGuardForTesting } from "../../../../test/e2e.helpers"
import { ensureRbacCatalog } from "../../../../test/rbac-test.helpers"
import { expectResponse, type Requester, testRequester } from "../../../../test/request"
import { ProjectsModule } from "../projects.module"

describe("Projects - updateProject", () => {
  let app: INestApplication<App>
  let request: Requester
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories

  let organizationId: string
  let projectId: string
  let accessToken: string | undefined = "token"
  let authSubject = "oidc|123"
  let expectActivityCreated: ReturnType<typeof bindExpectActivityCreated>

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({
      additionalImports: [ProjectsModule],
      applyOverrides: (moduleBuilder) => setupUserGuardForTesting(moduleBuilder, () => authSubject),
    })
    await ensureRbacCatalog(setup.module)
    repositories = setup.getAllRepositories()
    app = setup.module.createNestApplication()
    await app.init()
    request = testRequester(app)
    expectActivityCreated = bindExpectActivityCreated(repositories.activityRepository)
  })

  beforeEach(async () => {
    await clearTestDatabase(setup.dataSource)
    accessToken = "token"
    authSubject = "oidc|123"
  })

  afterAll(async () => {
    await teardownE2eTestDatabase(setup)
    await app.close()
  })

  const createContext = async () => {
    const { user, organization, project } = await createOrganizationWithProject(repositories)
    organizationId = organization.id
    projectId = project.id
    authSubject = user.authSubject!
    return { organization, project }
  }

  const subject = async (payload?: typeof ProjectsRoutes.updateOne.request) =>
    request({
      route: ProjectsRoutes.updateOne,
      pathParams: removeNullish({ organizationId, projectId }),
      token: accessToken,
      request: payload,
    })

  it("should update the project name and return the updated project", async () => {
    await createContext()

    const response = await subject({ payload: { name: "Updated Project" } })

    expectResponse(response, 200)
    expect(response.body.data.name).toBe("Updated Project")
    expect(response.body.data.organizationId).toBe(organizationId)

    const updatedProject = await repositories.projectRepository.findOne({
      where: { id: projectId },
    })
    expect(updatedProject?.name).toBe("Updated Project")

    await expectActivityCreated("project.update")
  })

  it("sets the conversation retention in days", async () => {
    const { project } = await createContext()

    const response = await subject({
      payload: { name: project.name, conversationRetentionDays: 30 },
    })

    expectResponse(response, 200)
    expect(response.body.data.conversationRetentionDays).toBe(30)

    const updatedProject = await repositories.projectRepository.findOneByOrFail({ id: projectId })
    expect(updatedProject.conversationRetentionDays).toBe(30)
  })

  it("rejects a null retention: keep-forever does not exist", async () => {
    const { project } = await createContext()
    await repositories.projectRepository.update(
      { id: projectId },
      { conversationRetentionDays: 30 },
    )

    const response = await subject({
      payload: {
        name: project.name,
        conversationRetentionDays: null,
      } as unknown as UpdateProjectRequestDto,
    })

    expectResponse(response, 400)
    const untouchedProject = await repositories.projectRepository.findOneByOrFail({
      id: projectId,
    })
    expect(untouchedProject.conversationRetentionDays).toBe(30)
  })

  it("keeps the retention untouched when the field is omitted", async () => {
    await createContext()
    await repositories.projectRepository.update(
      { id: projectId },
      { conversationRetentionDays: 30 },
    )

    const response = await subject({ payload: { name: "Renamed Project" } })

    expectResponse(response, 200)
    expect(response.body.data.conversationRetentionDays).toBe(30)
  })

  describe("what is kept of the public conversations", () => {
    const createPublicConversation = async () => {
      const { user, organization, project, agent } = await createOrganizationWithAgent(repositories)
      const embedConfig = agentEmbedConfigFactory
        .transient({ organization, project, agent })
        .build()
      await repositories.agentEmbedConfigRepository.save(embedConfig)
      const session = publicAgentSessionFactory.transient({ embedConfig }).build()
      await repositories.publicAgentSessionRepository.save(session)
      organizationId = organization.id
      projectId = project.id
      authSubject = user.authSubject!
      return { project, session }
    }
    const keepsCountersOnly = async (sessionId: string) =>
      (await repositories.publicAgentSessionRepository.findOneByOrFail({ id: sessionId }))
        .countersOnly

    it("keeps the text until someone chooses otherwise", async () => {
      const { project } = await createContext()

      const response = await subject({ payload: { name: project.name } })

      expect(response.body.data.conversationStorage).toBe("keep")
    })

    it("switches to counters only without touching the conversations already kept", async () => {
      const { project, session } = await createPublicConversation()

      const response = await subject({
        payload: { name: project.name, conversationStorage: "counters_only" },
      })

      expectResponse(response, 200)
      expect(response.body.data.conversationStorage).toBe("counters_only")
      expect(await keepsCountersOnly(session.id)).toBe(false)
    })

    it("hands the kept conversations to the erasure when the person confirms it", async () => {
      const { project, session } = await createPublicConversation()

      const response = await subject({
        payload: {
          name: project.name,
          conversationStorage: "counters_only",
          eraseKeptPublicConversations: true,
        },
      })

      expectResponse(response, 200)
      expect(await keepsCountersOnly(session.id)).toBe(true)
    })

    it("refuses to erase in a workspace that keeps the text, and changes nothing", async () => {
      const { project, session } = await createPublicConversation()

      const response = await subject({
        payload: { name: "Renamed Project", eraseKeptPublicConversations: true },
      })

      expectResponse(response, 400)
      expect(await keepsCountersOnly(session.id)).toBe(false)
      const untouched = await repositories.projectRepository.findOneByOrFail({ id: projectId })
      expect(untouched.name).toBe(project.name)
    })
  })

  it("rejects a non-positive retention", async () => {
    const { project } = await createContext()

    const response = await subject({
      payload: { name: project.name, conversationRetentionDays: 0 },
    })

    expectResponse(response, 400)
  })
})
