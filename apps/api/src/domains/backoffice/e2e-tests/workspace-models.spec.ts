import { randomUUID } from "node:crypto"
import {
  AgentModel,
  BACKOFFICE_ZONE_CONFLICT_CODE,
  type BackofficeProjectModelDto,
  BackofficeRoutes,
  type BackofficeZoneConflictDto,
  SpeechModel,
  SpeechTask,
  type VertexLocation,
} from "@bayes-platform/api-contracts"
import type { INestApplication } from "@nestjs/common"
import type { App } from "supertest/types"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import { ActivitiesModule } from "@/domains/activities/activities.module"
import type { Agent } from "@/domains/agents/agent.entity"
import { agentFactory } from "@/domains/agents/agent.factory"
import { agentSettingsFactory } from "@/domains/agents/settings/agent.settings.factory"
import type { Organization } from "@/domains/organizations/organization.entity"
import { createOrganizationWithProject } from "@/domains/organizations/organization.factory"
import type { Project } from "@/domains/projects/project.entity"
import { RbacModule } from "@/domains/rbac/rbac.module"
import type { User } from "@/domains/users/user.entity"
import { userFactory } from "@/domains/users/user.factory"
import { mockOidcEmailForSub, setupUserGuardForTesting } from "../../../../test/e2e.helpers"
import {
  assignPlatformStaffToUser,
  assignPlatformSuperadminToUser,
  ensureRbacCatalog,
} from "../../../../test/rbac-test.helpers"
import { expectResponse, type Requester, testRequester } from "../../../../test/request"
import { BackofficeModule } from "../backoffice.module"

// TEST-NET-3: a public address that needs no DNS lookup.
const PUBLIC_SERVER_URL = "https://203.0.113.10/v1"

describe("Backoffice - workspace models", () => {
  let app: INestApplication<App>
  let request: Requester
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories

  let authSubject = `oidc|${randomUUID()}`
  let accessToken: string | undefined = "token"
  let projectId: string
  let organization: Organization
  let project: Project

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({
      additionalImports: [BackofficeModule, RbacModule, ActivitiesModule],
      applyOverrides: (moduleBuilder) => setupUserGuardForTesting(moduleBuilder, () => authSubject),
    })
    await ensureRbacCatalog(setup.module)
    repositories = setup.getAllRepositories()
    app = setup.module.createNestApplication()
    await app.init()
    request = testRequester(app)
  })

  beforeEach(async () => {
    await clearTestDatabase(setup.dataSource)
    authSubject = `oidc|${randomUUID()}`
    accessToken = "token"
  })

  afterAll(async () => {
    await teardownE2eTestDatabase(setup)
    await app.close()
  })

  const createContext = async (
    assignGlobalRole: typeof assignPlatformSuperadminToUser = assignPlatformSuperadminToUser,
  ): Promise<User> => {
    const created = await createOrganizationWithProject(repositories)
    organization = created.organization
    project = created.project
    projectId = project.id
    const user = userFactory.build({ authSubject, email: mockOidcEmailForSub(authSubject) })
    await repositories.userRepository.save(user)
    await assignGlobalRole({ repositories, user })
    return user
  }

  const listModels = () =>
    request({
      route: BackofficeRoutes.listProjectModels,
      pathParams: { projectId },
      token: accessToken,
    })

  const setModel = (
    model: string,
    enabled: boolean,
    locations?: VertexLocation[],
    confirm?: boolean,
  ) =>
    request({
      route: BackofficeRoutes.setProjectModel,
      pathParams: { projectId },
      token: accessToken,
      request: {
        payload: {
          model,
          enabled,
          ...(locations ? { locations } : {}),
          ...(confirm ? { confirm } : {}),
        },
      },
    })

  const resetModel = (model: string, confirm?: boolean) =>
    request({
      route: BackofficeRoutes.resetProjectModel,
      pathParams: { projectId },
      token: accessToken,
      request: { payload: { model, ...(confirm ? { confirm } : {}) } },
    })

  const createAgent = async (name: string): Promise<Agent> =>
    repositories.agentRepository.save(
      agentFactory.transient({ organization, project }).build({ name }),
    )

  /** A version of the agent on the model, run in `location` when one is given. */
  const createRevision = async (
    agent: Agent,
    params: {
      model: AgentModel
      location?: VertexLocation
      revision: number
      isDraft?: boolean
      isProduction?: boolean
      isArchived?: boolean
    },
  ) => {
    const { location, ...fields } = params
    await repositories.agentSettingsRepository.save(
      agentSettingsFactory.transient({ organization, project, agent }).build({
        ...fields,
        providerOptions: location ? { providerOptions: { vertex: { location } } } : {},
      }),
    )
  }

  const createCustomModel = (
    payload: Partial<typeof BackofficeRoutes.createCustomModel.request.payload> = {},
  ) =>
    request({
      route: BackofficeRoutes.createCustomModel,
      pathParams: { projectId },
      token: accessToken,
      request: {
        payload: {
          name: "Gemma on the new server",
          baseModel: AgentModel.Gemma4_26B,
          baseUrl: PUBLIC_SERVER_URL,
          apiKey: "secret-key",
          servedModelName: null,
          ...payload,
        },
      },
    })

  /** The body of a 409 for a change of zones, on a route typed with its success body. */
  const conflictOf = (body: unknown) => body as BackofficeZoneConflictDto

  const entryOf = (models: BackofficeProjectModelDto[], model: AgentModel) =>
    models.find((entry) => entry.model === model)

  describe("auth", () => {
    it("refuses a request without token", async () => {
      await createContext()
      accessToken = undefined

      expectResponse(await listModels(), 401)
    })

    it("refuses platform staff, who do not hold the permission", async () => {
      await createContext(assignPlatformStaffToUser)

      expectResponse(await listModels(), 403)
      expectResponse(await createCustomModel(), 403)
    })
  })

  it("lists the models of the code with their default", async () => {
    await createContext()

    const response = await listModels()

    expectResponse(response, 200)
    expect(entryOf(response.body.data.models, AgentModel.Gemini35Flash)).toMatchObject({
      enabled: true,
      customized: false,
      deprecation: null,
      servedOutsideEu: false,
      locations: ["eu"],
    })
    expect(entryOf(response.body.data.models, AgentModel.Gemini25Flash)?.deprecation).toEqual({
      deprecatedOn: expect.any(String),
      recommendedReplacement: expect.any(String),
    })
    expect(entryOf(response.body.data.models, AgentModel.Gemma4_26B)).toMatchObject({
      selfHosted: true,
      enabled: false,
      customized: false,
      locations: null,
    })
  })

  it("allows the zones of a Gemini model, keeps them when the model is turned off, then resets them", async () => {
    await createContext()

    const allowed = await setModel(AgentModel.Gemini35Flash, true, ["global", "eu"])

    expectResponse(allowed, 200)
    expect(entryOf(allowed.body.data.models, AgentModel.Gemini35Flash)).toMatchObject({
      customized: true,
      locations: ["eu", "global"],
    })

    const turnedOff = await setModel(AgentModel.Gemini35Flash, false)

    expect(entryOf(turnedOff.body.data.models, AgentModel.Gemini35Flash)).toMatchObject({
      enabled: false,
      locations: ["eu", "global"],
    })

    const reset = await request({
      route: BackofficeRoutes.resetProjectModel,
      pathParams: { projectId },
      token: accessToken,
      request: { payload: { model: AgentModel.Gemini35Flash } },
    })

    expect(entryOf(reset.body.data.models, AgentModel.Gemini35Flash)).toMatchObject({
      enabled: true,
      customized: false,
      locations: ["eu"],
    })
  })

  describe("zones that agent versions use", () => {
    it("refuses zones that leave agent versions with no zone, then saves them once confirmed", async () => {
      await createContext()
      const agent = await createAgent("Helpful Assistant")
      const model = AgentModel.Gemini35Flash
      await createRevision(agent, { model, location: "eu", revision: 1, isProduction: true })
      await createRevision(agent, { model, location: "us", revision: 2, isDraft: true })
      await createRevision(agent, { model, location: "global", revision: 3, isArchived: true })
      // Another model, and a version with no zone of its own: neither is listed.
      await createRevision(agent, {
        model: AgentModel.Gemini31FlashLite,
        location: "eu",
        revision: 4,
      })
      await createRevision(agent, { model, revision: 5 })

      const refused = await setModel(model, true, ["global"])

      expectResponse(refused, 409)
      expect(conflictOf(refused.body).code).toBe(BACKOFFICE_ZONE_CONFLICT_CODE)
      expect(
        conflictOf(refused.body).revisions.map((revision) => ({
          agentName: revision.agentName,
          revision: revision.revision,
          location: revision.location,
          isDraft: revision.isDraft,
          isProduction: revision.isProduction,
        })),
      ).toEqual([
        {
          agentName: "Helpful Assistant",
          revision: 1,
          location: "eu",
          isDraft: false,
          isProduction: true,
        },
        {
          agentName: "Helpful Assistant",
          revision: 2,
          location: "us",
          isDraft: true,
          isProduction: false,
        },
      ])
      expect(entryOf((await listModels()).body.data.models, model)).toMatchObject({
        customized: false,
        locations: ["eu"],
      })

      const confirmed = await setModel(model, true, ["global"], true)

      expectResponse(confirmed, 200)
      expect(entryOf(confirmed.body.data.models, model)).toMatchObject({ locations: ["global"] })
    })

    it("saves zones without asking when each version keeps a zone at least as protective", async () => {
      await createContext()
      const agent = await createAgent("Helpful Assistant")
      const model = AgentModel.Gemini35Flash
      await createRevision(agent, { model, location: "global", revision: 1, isProduction: true })
      await createRevision(agent, { model, location: "us", revision: 2 })

      expectResponse(await setModel(model, true, ["eu"]), 200)
    })

    it("refuses a reset to default zones that leaves versions with no zone, unless confirmed", async () => {
      await createContext()
      const agent = await createAgent("Helpful Assistant")
      // Google serves this model outside the EU: its default zone is the global one.
      const model = AgentModel.Gemini4Carbon
      expectResponse(await setModel(model, true, ["eu", "global"]), 200)
      await createRevision(agent, { model, location: "eu", revision: 1, isProduction: true })

      const refused = await resetModel(model)

      expectResponse(refused, 409)
      expect(conflictOf(refused.body).revisions).toHaveLength(1)

      const confirmed = await resetModel(model, true)

      expectResponse(confirmed, 201)
      expect(entryOf(confirmed.body.data.models, model)).toMatchObject({
        customized: false,
        locations: ["global"],
      })
    })
  })

  it("refuses zones for a model that takes none, and an empty list of zones", async () => {
    await createContext()

    expectResponse(await setModel(AgentModel.Gemma4_26B, true, ["eu"]), 400)
    expectResponse(await setModel(AgentModel.Gemini35Flash, true, []), 400)
  })

  it("turns a model on for the workspace, then back to its default", async () => {
    await createContext()

    const turnedOn = await setModel(AgentModel.Gemma4_26B, true)

    expectResponse(turnedOn, 200)
    expect(entryOf(turnedOn.body.data.models, AgentModel.Gemma4_26B)).toMatchObject({
      enabled: true,
      customized: true,
    })

    const reset = await request({
      route: BackofficeRoutes.resetProjectModel,
      pathParams: { projectId },
      token: accessToken,
      request: { payload: { model: AgentModel.Gemma4_26B } },
    })

    expectResponse(reset, 201)
    expect(entryOf(reset.body.data.models, AgentModel.Gemma4_26B)).toMatchObject({
      enabled: false,
      customized: false,
    })
  })

  describe("speech models", () => {
    it("lists them off, then turns one on like a model that writes answers", async () => {
      await createContext()

      const listed = await listModels()
      expect(listed.body.data.speechModels).toEqual([
        {
          model: SpeechModel.WhisperLargeV3Turbo,
          task: SpeechTask.Transcription,
          displayName: "Whisper Large v3 Turbo",
          vendor: "OpenAI",
          enabled: false,
          customized: false,
          hasPlatformServer: expect.any(Boolean),
        },
        {
          model: SpeechModel.Qwen3Tts17BCustomVoice,
          task: SpeechTask.Synthesis,
          displayName: "Qwen3 TTS 1.7B",
          vendor: "Qwen",
          enabled: false,
          customized: false,
          hasPlatformServer: expect.any(Boolean),
        },
      ])

      const turnedOn = await request({
        route: BackofficeRoutes.setProjectModel,
        pathParams: { projectId },
        token: accessToken,
        request: { payload: { model: SpeechModel.WhisperLargeV3Turbo, enabled: true } },
      })

      expectResponse(turnedOn, 200)
      expect(turnedOn.body.data.speechModels[0]).toMatchObject({ enabled: true, customized: true })
    })

    it("adds a speech model on a server of the workspace, counted once an agent dictates with it", async () => {
      await createContext()

      const created = await createCustomModel({
        name: "Whisper of the workspace",
        baseModel: SpeechModel.WhisperLargeV3Turbo,
      })

      expectResponse(created, 201)
      const added = created.body.data.customModels[0]
      expect(added).toMatchObject({
        baseModel: SpeechModel.WhisperLargeV3Turbo,
        provider: null,
        task: SpeechTask.Transcription,
      })
      expect(created.body.data.types).toContainEqual({
        model: SpeechModel.WhisperLargeV3Turbo,
        provider: null,
        task: SpeechTask.Transcription,
      })

      const agent = await createAgent("Helpful Assistant")
      await repositories.agentSettingsRepository.save(
        agentSettingsFactory.transient({ organization, project, agent }).build({
          dictationModel: SpeechModel.WhisperLargeV3Turbo,
          dictationCustomModelId: added?.id ?? null,
        }),
      )
      const listedAgain = await request({
        route: BackofficeRoutes.listCustomModels,
        pathParams: { projectId },
        token: accessToken,
      })
      expect(listedAgain.body.data.customModels[0]?.agentCount).toBe(1)
    })
  })

  it("adds a model with a key it never sends back, and records who did", async () => {
    const user = await createContext()

    const response = await createCustomModel()

    expectResponse(response, 201)
    expect(response.body.data.customModels).toEqual([
      expect.objectContaining({
        name: "Gemma on the new server",
        baseModel: AgentModel.Gemma4_26B,
        baseUrl: PUBLIC_SERVER_URL,
        hasApiKey: true,
        agentCount: 0,
      }),
    ])
    expect(response.body.data.types.map((type) => type.model)).toContain(AgentModel.Qwen38_27B)
    expect(JSON.stringify(response.body)).not.toContain("secret-key")
    const activities: { action: string; userId: string }[] = await setup.dataSource.query(
      `SELECT action, user_id AS "userId" FROM activity`,
    )
    expect(activities).toEqual([{ action: "backoffice.custom_model.create", userId: user.id }])
  })

  it.each([
    ["http://203.0.113.10/v1", "https"],
    ["https://10.0.0.5/v1", "public address"],
    ["https://169.254.169.254/", "public address"],
    ["https://user:pass@203.0.113.10/v1", "credentials"],
  ])("refuses the unsafe server %s", async (baseUrl, message) => {
    await createContext()

    const response = await createCustomModel({ baseUrl })

    expectResponse(response, 400)
    expect(JSON.stringify(response.body)).toContain(message)
  })

  it("refuses a type that is not self-hosted", async () => {
    await createContext()

    expectResponse(await createCustomModel({ baseModel: AgentModel.Gemini35Flash }), 400)
  })

  it("updates then deletes an added model", async () => {
    await createContext()
    const created = await createCustomModel()
    const customModelId = created.body.data.customModels[0]?.id ?? ""

    const updated = await request({
      route: BackofficeRoutes.updateCustomModel,
      pathParams: { projectId, customModelId },
      token: accessToken,
      request: {
        payload: { name: "Renamed", baseUrl: PUBLIC_SERVER_URL, servedModelName: "gemma-new" },
      },
    })

    expectResponse(updated, 200)
    expect(updated.body.data.customModels[0]).toMatchObject({
      name: "Renamed",
      servedModelName: "gemma-new",
      hasApiKey: true,
    })

    const deleted = await request({
      route: BackofficeRoutes.deleteCustomModel,
      pathParams: { projectId, customModelId },
      token: accessToken,
    })

    expectResponse(deleted, 200)
    expect(deleted.body.data.customModels).toEqual([])
  })

  it("answers 404 for a workspace that does not exist", async () => {
    await createContext()
    projectId = randomUUID()

    expectResponse(await listModels(), 404)
    expectResponse(await createCustomModel(), 404)
  })
})
