import { randomUUID } from "node:crypto"
import { afterAll } from "@jest/globals"
import type { INestApplication } from "@nestjs/common"
import request from "supertest"
import type { App } from "supertest/types"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import { agentFactory } from "@/domains/agents/agent.factory"
import {
  createOrganizationWithAgent,
  createOrganizationWithProject,
} from "@/domains/organizations/organization.factory"
import { agentEmbedConfigFactory } from "../../agent-embed-configs/agent-embed-config.factory"
import { publicAgentSessionFactory } from "../../public-agent-sessions/public-agent-session.factory"
import { PublicChatModule } from "../../public-chat.module"

describe("PublicChat - Auth", () => {
  let app: INestApplication<App>
  let repositories: AllRepositories
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>

  let embedToken: string | null = randomUUID()
  let sessionId: string | null = randomUUID()
  let sessionToken: string | null = "valid-token"

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({
      additionalImports: [PublicChatModule],
    })
    repositories = setup.getAllRepositories()
    app = setup.module.createNestApplication()
    await app.init()
  })

  beforeEach(async () => {
    await clearTestDatabase(setup.dataSource)
    embedToken = randomUUID()
    sessionId = randomUUID()
    sessionToken = "valid-token"
  })

  afterAll(async () => {
    await teardownE2eTestDatabase(setup)
    await app.close()
  })

  const createContext = async () => {
    const { organization, project } = await createOrganizationWithProject(repositories)
    const agent = agentFactory.transient({ organization, project }).build()
    await repositories.agentRepository.save(agent)
    const embedConfig = agentEmbedConfigFactory
      .transient({ organization, project, agent })
      .build({ isEnabled: true })
    await repositories.agentEmbedConfigRepository.save(embedConfig)

    const knownToken = randomUUID()
    const session = publicAgentSessionFactory
      .transient({ embedConfig, sessionToken: knownToken })
      .build()
    await repositories.publicAgentSessionRepository.save(session)

    embedToken = embedConfig.embedToken
    sessionId = session.id
    sessionToken = knownToken

    return { organization, project, agent, embedConfig, session }
  }

  // ──────────────────────────────────────────────────
  // POST /public/v1/agents/:embedToken/sessions
  // ──────────────────────────────────────────────────
  describe("createSession", () => {
    const subject = () =>
      request(app.getHttpServer())
        .post(`/public/v1/agents/${embedToken}/sessions`)
        .set("Connection", "close")
        .send({ payload: {} })

    it("returns 401 when embedToken does not exist", async () => {
      embedToken = randomUUID()
      const response = await subject()
      expect(response.status).toBe(401)
    })

    it("returns 403 when embed access is disabled", async () => {
      const { organization, project } = await createOrganizationWithProject(repositories)
      const agent = agentFactory.transient({ organization, project }).build()
      await repositories.agentRepository.save(agent)
      const disabledConfig = agentEmbedConfigFactory
        .transient({ organization, project, agent })
        .build({ isEnabled: false })
      await repositories.agentEmbedConfigRepository.save(disabledConfig)

      embedToken = disabledConfig.embedToken
      const response = await subject()
      expect(response.status).toBe(403)
    })

    it("returns 403 when Origin is not in allowedOrigins", async () => {
      const { organization, project, agent } = await createOrganizationWithAgent(repositories)
      const restrictedConfig = agentEmbedConfigFactory
        .transient({ organization, project, agent })
        .build({
          isEnabled: true,
          integrationMode: "api",
          allowedOrigins: ["https://allowed.example.com"],
        })
      await repositories.agentEmbedConfigRepository.save(restrictedConfig)

      embedToken = restrictedConfig.embedToken
      const response = await request(app.getHttpServer())
        .post(`/public/v1/agents/${embedToken}/sessions`)
        .set("Connection", "close")
        .set("Origin", "https://evil.example.com")
        .send({ payload: {} })
      expect(response.status).toBe(403)
    })

    it("returns 201 when Origin matches allowedOrigins", async () => {
      const { organization, project, agent } = await createOrganizationWithAgent(repositories)
      const restrictedConfig = agentEmbedConfigFactory
        .transient({ organization, project, agent })
        .build({
          isEnabled: true,
          integrationMode: "api",
          allowedOrigins: ["https://allowed.example.com"],
        })
      await repositories.agentEmbedConfigRepository.save(restrictedConfig)

      embedToken = restrictedConfig.embedToken
      const response = await request(app.getHttpServer())
        .post(`/public/v1/agents/${embedToken}/sessions`)
        .set("Connection", "close")
        .set("Origin", "https://allowed.example.com")
        .send({ payload: {} })
      expect(response.status).toBe(201)
    })

    describe("in widget mode, with allowed sites", () => {
      const previous = process.env.WEB_AGENT_EMBED_URL
      const createSessionFrom = async (origin: string | null) => {
        const { organization, project, agent } = await createOrganizationWithAgent(repositories)
        const widgetConfig = agentEmbedConfigFactory
          .transient({ organization, project, agent })
          .build({
            isEnabled: true,
            integrationMode: "widget",
            allowedOrigins: ["https://allowed.example.com"],
          })
        await repositories.agentEmbedConfigRepository.save(widgetConfig)
        const call = request(app.getHttpServer())
          .post(`/public/v1/agents/${widgetConfig.embedToken}/sessions`)
          .set("Connection", "close")
        if (origin) call.set("Origin", origin)
        return call.send({ payload: {} })
      }

      afterEach(() => {
        process.env.WEB_AGENT_EMBED_URL = previous
      })

      it("accepts the platform's widget and refuses every other page, an allowed site included", async () => {
        process.env.WEB_AGENT_EMBED_URL = "https://widget.platform.example"
        expect((await createSessionFrom("https://widget.platform.example")).status).toBe(201)
        expect((await createSessionFrom("https://allowed.example.com")).status).toBe(403)
        expect((await createSessionFrom("https://evil.example.com")).status).toBe(403)
      })

      it("lets a call without an Origin header through, as in API mode", async () => {
        process.env.WEB_AGENT_EMBED_URL = "https://widget.platform.example"
        expect((await createSessionFrom(null)).status).toBe(201)
      })

      it("checks nothing when the API does not know the widget's origin", async () => {
        delete process.env.WEB_AGENT_EMBED_URL
        expect((await createSessionFrom("https://anything.example.com")).status).toBe(201)
      })
    })
  })

  // ──────────────────────────────────────────────────
  // GET /public/v1/agents/:embedToken/sessions/:sessionId
  // ──────────────────────────────────────────────────
  describe("getSession", () => {
    const subject = () =>
      request(app.getHttpServer())
        .get(`/public/v1/agents/${embedToken}/sessions/${sessionId}`)
        .set("Connection", "close")
        .set("X-Session-Token", sessionToken ?? "")

    it("returns 401 when embedToken does not exist", async () => {
      await createContext()
      embedToken = randomUUID()
      const response = await subject()
      expect(response.status).toBe(401)
    })

    it("returns 401 when X-Session-Token header is missing", async () => {
      await createContext()
      const response = await request(app.getHttpServer())
        .get(`/public/v1/agents/${embedToken}/sessions/${sessionId}`)
        .set("Connection", "close")
      expect(response.status).toBe(401)
    })

    it("returns 401 when session token is invalid", async () => {
      await createContext()
      sessionToken = "wrong-token"
      const response = await subject()
      expect(response.status).toBe(401)
    })

    it("returns 401 when sessionId belongs to a different embed config", async () => {
      await createContext()
      const { organization, project } = await createOrganizationWithProject(repositories)
      const agent2 = agentFactory.transient({ organization, project }).build()
      await repositories.agentRepository.save(agent2)
      const otherConfig = agentEmbedConfigFactory
        .transient({ organization, project, agent: agent2 })
        .build({ isEnabled: true })
      await repositories.agentEmbedConfigRepository.save(otherConfig)

      embedToken = otherConfig.embedToken
      const response = await subject()
      expect(response.status).toBe(401)
    })

    it("returns 410 SESSION_EXPIRED when the retention purge emptied the session", async () => {
      const { session } = await createContext()
      await repositories.publicAgentSessionRepository.update(session.id, { purgedAt: new Date() })
      const response = await subject()
      expect(response.status).toBe(410)
      expect(response.body.code).toBe("SESSION_EXPIRED")
    })

    it("returns 200 with valid token", async () => {
      await createContext()
      const response = await subject()
      expect(response.status).toBe(200)
    })
  })

  // ──────────────────────────────────────────────────
  // GET /public/v1/agents/:embedToken/sessions/:sessionId/mcp-app-html
  // ──────────────────────────────────────────────────
  describe("getMcpAppHtml", () => {
    const subject = () =>
      request(app.getHttpServer())
        .get(`/public/v1/agents/${embedToken}/sessions/${sessionId}/mcp-app-html`)
        .set("Connection", "close")
        .set("X-Session-Token", sessionToken ?? "")

    it("returns 401 when embedToken does not exist", async () => {
      await createContext()
      embedToken = randomUUID()
      const response = await subject()
      expect(response.status).toBe(401)
    })

    it("returns 401 when X-Session-Token header is missing", async () => {
      await createContext()
      const response = await request(app.getHttpServer())
        .get(`/public/v1/agents/${embedToken}/sessions/${sessionId}/mcp-app-html`)
        .set("Connection", "close")
      expect(response.status).toBe(401)
    })

    it("returns 401 when session token is invalid", async () => {
      await createContext()
      sessionToken = "wrong-token"
      const response = await subject()
      expect(response.status).toBe(401)
    })

    it("returns 410 SESSION_EXPIRED when the retention purge emptied the session", async () => {
      const { session } = await createContext()
      await repositories.publicAgentSessionRepository.update(session.id, { purgedAt: new Date() })
      const response = await subject()
      expect(response.status).toBe(410)
      expect(response.body.code).toBe("SESSION_EXPIRED")
    })

    it("returns 200 with an empty list for a session without cards", async () => {
      await createContext()
      const response = await subject()
      expect(response.status).toBe(200)
      expect(response.body.data).toEqual([])
    })
  })

  // ──────────────────────────────────────────────────
  // POST /public/v1/agents/:embedToken/sessions/:sessionId/messages/stream
  // ──────────────────────────────────────────────────
  describe("streamReply", () => {
    const streamPath = () => `/public/v1/agents/${embedToken}/sessions/${sessionId}/messages/stream`
    const subject = () =>
      request(app.getHttpServer())
        .post(streamPath())
        .send({ payload: { content: "Hello" } })
        .set("Connection", "close")
        .set("X-Session-Token", sessionToken ?? "")

    it("returns 401 when embedToken does not exist", async () => {
      await createContext()
      embedToken = randomUUID()
      const response = await subject()
      expect(response.status).toBe(401)
    })

    it("returns 401 when X-Session-Token header is missing", async () => {
      await createContext()
      const response = await request(app.getHttpServer())
        .post(streamPath())
        .send({ payload: { content: "Hello" } })
        .set("Connection", "close")
      expect(response.status).toBe(401)
    })

    it("returns 401 when session token is invalid", async () => {
      await createContext()
      sessionToken = "wrong-token"
      const response = await subject()
      expect(response.status).toBe(401)
    })

    it("returns 410 SESSION_EXPIRED when the retention purge emptied the session", async () => {
      const { session } = await createContext()
      await repositories.publicAgentSessionRepository.update(session.id, { purgedAt: new Date() })
      const response = await subject()
      expect(response.status).toBe(410)
      expect(response.body.code).toBe("SESSION_EXPIRED")
    })
  })
})
