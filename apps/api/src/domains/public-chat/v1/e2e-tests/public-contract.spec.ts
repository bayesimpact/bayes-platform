import { randomUUID } from "node:crypto"
import {
  PUBLIC_API_MAJOR,
  PUBLIC_PATH_PREFIX,
  PublicChatLegacyRoutes,
  PublicChatRoutes,
  type PublicStreamEventPayload,
} from "@bayes-platform/api-contracts"
import { afterAll } from "@jest/globals"
import type { INestApplication } from "@nestjs/common"
import request from "supertest"
import type { App } from "supertest/types"
import { parseSseBlocks, parseSseDataEvents } from "@/common/test/sse.helpers"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import { buildCorsOptionsDelegate } from "@/config/cors"
import { createOrganizationWithAgent } from "@/domains/organizations/organization.factory"
import { agentEmbedConfigFactory } from "../../agent-embed-configs/agent-embed-config.factory"
import { createEmbedConfigWithSession } from "../../public-chat.factory"
import { PublicChatModule } from "../../public-chat.module"

/**
 * Pins the wire-level facts of the public chat API contract v1 that types cannot
 * express: literal paths, methods, error bodies, SSE framing and CORS. A failing
 * test here means the public contract changed: follow docs/public-api-contract.md.
 */
describe("PublicChat - contract v1", () => {
  let app: INestApplication<App>
  let repositories: AllRepositories
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>

  let embedToken: string
  let sessionId: string
  let sessionToken: string

  const publicBase = `/${PUBLIC_PATH_PREFIX}/${PUBLIC_API_MAJOR}/agents/:embedToken`
  const hostOrigin = "https://host-page.example"

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({
      additionalImports: [PublicChatModule],
    })
    repositories = setup.getAllRepositories()
    app = setup.module.createNestApplication()
    app.enableCors(buildCorsOptionsDelegate(["https://platform.example"]))
    await app.init()
  })

  beforeEach(async () => {
    await clearTestDatabase(setup.dataSource)
  })

  afterAll(async () => {
    await teardownE2eTestDatabase(setup)
    await app.close()
  })

  const createContext = async () => {
    const context = await createEmbedConfigWithSession(repositories)
    embedToken = context.embedConfig.embedToken
    sessionId = context.session.id
    sessionToken = context.sessionToken
    return context
  }

  const pathParams = () => ({ embedToken, sessionId })

  const parseDataEvents = (text: string) => parseSseDataEvents<PublicStreamEventPayload>(text)

  describe("routes", () => {
    it("declares the v1 paths and methods", () => {
      expect(PUBLIC_PATH_PREFIX).toBe("public")
      expect(PUBLIC_API_MAJOR).toBe("v1")
      expect(PublicChatRoutes.getConfig).toMatchObject({
        method: "get",
        path: `${publicBase}/config`,
      })
      expect(PublicChatRoutes.createSession).toMatchObject({
        method: "post",
        path: `${publicBase}/sessions`,
      })
      expect(PublicChatRoutes.getSession).toMatchObject({
        method: "get",
        path: `${publicBase}/sessions/:sessionId`,
      })
      expect(PublicChatRoutes.getMcpAppHtml).toMatchObject({
        method: "get",
        path: `${publicBase}/sessions/:sessionId/mcp-app-html`,
      })
      expect(PublicChatRoutes.streamMessages).toMatchObject({
        method: "get",
        path: `${publicBase}/sessions/:sessionId/messages/stream`,
      })
      expect(PublicChatRoutes.streamReply).toMatchObject({
        method: "post",
        path: `${publicBase}/sessions/:sessionId/messages/stream`,
      })
    })

    it("does not serve the POST stream on the unprefixed paths", () => {
      expect(PublicChatLegacyRoutes).not.toHaveProperty("streamReply")
    })

    it("does not accept POST on the unprefixed stream path", async () => {
      await createContext()
      const response = await request(app.getHttpServer())
        .post(PublicChatLegacyRoutes.streamMessages.getPath(pathParams()))
        .set("Connection", "close")
        .set("X-Session-Token", sessionToken)
        .send({ payload: { content: "Hello" } })
      expect(response.status).toBe(404)
    })
  })

  describe("error bodies", () => {
    const expectError = (
      response: request.Response,
      statusCode: number,
      message: string,
      error: string,
    ) => {
      expect(response.status).toBe(statusCode)
      expect(response.body).toEqual({ statusCode, message, error })
    }

    it("401 Invalid embed token", async () => {
      const response = await request(app.getHttpServer())
        .get(PublicChatRoutes.getConfig.getPath({ embedToken: randomUUID() }))
        .set("Connection", "close")
      expectError(response, 401, "Invalid embed token", "Unauthorized")
    })

    it("403 Embed access is disabled for this agent", async () => {
      const { organization, project, agent } = await createOrganizationWithAgent(repositories)
      const disabledConfig = agentEmbedConfigFactory
        .transient({ organization, project, agent })
        .build({ isEnabled: false })
      await repositories.agentEmbedConfigRepository.save(disabledConfig)
      const response = await request(app.getHttpServer())
        .get(PublicChatRoutes.getConfig.getPath({ embedToken: disabledConfig.embedToken }))
        .set("Connection", "close")
      expectError(response, 403, "Embed access is disabled for this agent", "Forbidden")
    })

    it("403 Origin not allowed", async () => {
      const { organization, project, agent } = await createOrganizationWithAgent(repositories)
      const restrictedConfig = agentEmbedConfigFactory
        .transient({ organization, project, agent })
        .build({
          isEnabled: true,
          integrationMode: "api",
          allowedOrigins: ["https://allowed.example"],
        })
      await repositories.agentEmbedConfigRepository.save(restrictedConfig)
      const response = await request(app.getHttpServer())
        .get(PublicChatRoutes.getConfig.getPath({ embedToken: restrictedConfig.embedToken }))
        .set("Connection", "close")
        .set("Origin", hostOrigin)
      expectError(response, 403, "Origin not allowed", "Forbidden")
    })

    it("403 Origin not allowed, in widget mode, for any page but the platform's widget", async () => {
      const previous = process.env.WEB_AGENT_EMBED_URL
      process.env.WEB_AGENT_EMBED_URL = "https://widget.platform.example"
      try {
        const { organization, project, agent } = await createOrganizationWithAgent(repositories)
        const widgetConfig = agentEmbedConfigFactory
          .transient({ organization, project, agent })
          .build({
            isEnabled: true,
            integrationMode: "widget",
            allowedOrigins: ["https://allowed.example"],
          })
        await repositories.agentEmbedConfigRepository.save(widgetConfig)
        const getConfig = (origin: string) =>
          request(app.getHttpServer())
            .get(PublicChatRoutes.getConfig.getPath({ embedToken: widgetConfig.embedToken }))
            .set("Connection", "close")
            .set("Origin", origin)

        // The allowed site frames the widget: its own pages do not call the API.
        expectError(
          await getConfig("https://allowed.example"),
          403,
          "Origin not allowed",
          "Forbidden",
        )
        expect((await getConfig("https://widget.platform.example")).status).toBe(200)
      } finally {
        process.env.WEB_AGENT_EMBED_URL = previous
      }
    })

    it("401 Missing session token", async () => {
      await createContext()
      const response = await request(app.getHttpServer())
        .get(PublicChatRoutes.getSession.getPath(pathParams()))
        .set("Connection", "close")
      expectError(response, 401, "Missing session token", "Unauthorized")
    })

    it("401 Invalid session token", async () => {
      await createContext()
      const response = await request(app.getHttpServer())
        .get(PublicChatRoutes.getSession.getPath(pathParams()))
        .set("Connection", "close")
        .set("X-Session-Token", "wrong-token")
      expectError(response, 401, "Invalid session token", "Unauthorized")
    })

    it("401 Session does not belong to this agent", async () => {
      await createContext()
      const { organization, project, agent } = await createOrganizationWithAgent(repositories)
      const otherConfig = agentEmbedConfigFactory
        .transient({ organization, project, agent })
        .build({ isEnabled: true })
      await repositories.agentEmbedConfigRepository.save(otherConfig)
      const response = await request(app.getHttpServer())
        .get(PublicChatRoutes.getSession.getPath({ embedToken: otherConfig.embedToken, sessionId }))
        .set("Connection", "close")
        .set("X-Session-Token", sessionToken)
      expectError(response, 401, "Session does not belong to this agent", "Unauthorized")
    })

    it("410 Session expired", async () => {
      await createContext()
      await repositories.publicAgentSessionRepository.update(sessionId, { purgedAt: new Date() })
      const response = await request(app.getHttpServer())
        .get(PublicChatRoutes.getSession.getPath(pathParams()))
        .set("Connection", "close")
        .set("X-Session-Token", sessionToken)
      expect(response.status).toBe(410)
      expect(response.body).toEqual({
        statusCode: 410,
        message: "Session expired",
        error: "Gone",
        code: "SESSION_EXPIRED",
      })
    })
  })

  describe("session messages", () => {
    it("serves follow-up questions as a suggestFollowUpQuestions tool call (1.4)", async () => {
      const { embedConfig, agentSettings } = await createContext()
      await repositories.agentMessageRepository.save({
        id: randomUUID(),
        sessionId,
        organizationId: embedConfig.organizationId,
        projectId: embedConfig.projectId,
        agentSettingsId: agentSettings.id,
        role: "assistant" as const,
        content: "A subscription renews each month.",
        status: "completed" as const,
        startedAt: new Date("2026-01-01T10:00:01Z"),
        completedAt: new Date("2026-01-01T10:00:02Z"),
        toolCalls: [
          {
            id: "call-1",
            name: "suggestFollowUpQuestions",
            arguments: { questions: ["How do I cancel?", "Can I change my plan?"] },
          },
        ],
        documentId: null,
        attachmentDocumentId: null,
        createdAt: new Date("2026-01-01T10:00:01Z"),
        updatedAt: new Date("2026-01-01T10:00:02Z"),
        deletedAt: null,
      })

      const response = await request(app.getHttpServer())
        .get(PublicChatRoutes.getSession.getPath(pathParams()))
        .set("Connection", "close")
        .set("X-Session-Token", sessionToken)

      expect(response.status).toBe(200)
      expect(response.body.data.messages[0].toolCalls).toEqual([
        {
          id: "call-1",
          name: "suggestFollowUpQuestions",
          arguments: { questions: ["How do I cancel?", "Can I change my plan?"] },
        },
      ])
    })
  })

  describe("server-sent events", () => {
    const stream = (query: string) =>
      request(app.getHttpServer())
        .get(PublicChatRoutes.streamMessages.getPath(pathParams()))
        .query({ q: query })
        .set("Connection", "close")
        .set("X-Session-Token", sessionToken)

    const streamReply = (body: unknown) =>
      request(app.getHttpServer())
        .post(PublicChatRoutes.streamReply.getPath(pathParams()))
        .send(body as object)
        .set("Connection", "close")
        .set("X-Session-Token", sessionToken)

    const sendHello = {
      "GET ?q=": () => stream(JSON.stringify({ payload: { content: "Hello" } })),
      "POST body": () => streamReply({ payload: { content: "Hello" } }),
    }

    it.each(
      Object.entries(sendHello),
    )("frames each event as id + data, start then chunks then end (%s)", async (_name, send) => {
      await createContext()
      const response = await send()
      expect(response.status).toBe(200)
      expect(response.headers["content-type"]).toMatch(/^text\/event-stream/)
      expect(response.text.startsWith("\n")).toBe(true)

      const blocks = parseSseBlocks(response.text)
      blocks.forEach((lines, index) => {
        expect(lines).toHaveLength(2)
        expect(lines[0]).toBe(`id: ${index + 1}`)
        expect(lines[1]?.startsWith("data: ")).toBe(true)
      })

      const events = parseDataEvents(response.text)
      const types = events.map((event) => event.type)
      expect(types[0]).toBe("start")
      expect(types.at(-1)).toBe("end")
      // Documented order: any number of chunk and notify_client events in
      // between (the post-turn classification notifies the session update).
      expect(types.slice(1, -1).every((type) => type === "chunk" || type === "notify_client")).toBe(
        true,
      )
      const endEvent = events.at(-1)
      const startEvent = events[0]
      const chunks = events.filter(
        (event): event is Extract<PublicStreamEventPayload, { type: "chunk" }> =>
          event.type === "chunk",
      )
      expect(endEvent?.type === "end" && endEvent.fullContent).toBe(
        chunks.map((event) => event.content).join(""),
      )
      const startMessageId = startEvent?.type === "start" ? startEvent.messageId : undefined
      expect(chunks.every((event) => event.messageId === startMessageId)).toBe(true)
    })

    it.each([
      [
        "GET ?q=",
        () => stream(JSON.stringify({ payload: { content: "Hello", citations: "inline" } })),
      ],
      ["POST body", () => streamReply({ payload: { content: "Hello", citations: "inline" } })],
    ])("accepts citations: inline and ends the stream normally (1.6, %s)", async (_name, send) => {
      await createContext()
      const response = await send()
      expect(response.status).toBe(200)
      const types = parseDataEvents(response.text).map((event) => event.type)
      expect(types[0]).toBe("start")
      expect(types.at(-1)).toBe("end")
    })

    it("rejects an unknown citations mode as one error event inside the stream", async () => {
      await createContext()
      const response = await streamReply({ payload: { content: "Hello", citations: "footnotes" } })
      expect(response.status).toBe(200)
      expect(parseDataEvents(response.text)).toEqual([
        { type: "error", messageId: "", error: "Invalid citations mode" },
      ])
    })

    it("rejects an invalid q payload as one error event inside the stream, not as a JSON error", async () => {
      await createContext()
      const response = await stream("not-json")
      expect(response.status).toBe(200)
      expect(response.headers["content-type"]).toMatch(/^text\/event-stream/)
      expect(response.text).not.toContain("event:")
      expect(parseDataEvents(response.text)).toEqual([
        { type: "error", messageId: "", error: "Invalid query format" },
      ])
    })

    it("rejects an empty message as one error event inside the stream", async () => {
      await createContext()
      const response = await stream(JSON.stringify({ payload: { content: "   " } }))
      expect(response.status).toBe(200)
      expect(response.text).not.toContain("event:")
      expect(parseDataEvents(response.text)).toEqual([
        { type: "error", messageId: "", error: "User content must not be empty" },
      ])
    })

    it("rejects an invalid POST body as one error event inside the stream, not as a JSON error", async () => {
      await createContext()
      const response = await streamReply({ payload: null })
      expect(response.status).toBe(200)
      expect(response.headers["content-type"]).toMatch(/^text\/event-stream/)
      expect(response.text).not.toContain("event:")
      expect(parseDataEvents(response.text)).toEqual([
        { type: "error", messageId: "", error: "Invalid request body" },
      ])
    })

    it("rejects an empty message in the POST body as one error event inside the stream", async () => {
      await createContext()
      const response = await streamReply({ payload: { content: "   " } })
      expect(response.status).toBe(200)
      expect(parseDataEvents(response.text)).toEqual([
        { type: "error", messageId: "", error: "User content must not be empty" },
      ])
    })
  })

  describe("CORS", () => {
    it("answers the preflight of the POST stream with a JSON body", async () => {
      await createContext()
      const response = await request(app.getHttpServer())
        .options(PublicChatRoutes.streamReply.getPath(pathParams()))
        .set("Connection", "close")
        .set("Origin", hostOrigin)
        .set("Access-Control-Request-Method", "POST")
        .set("Access-Control-Request-Headers", "content-type,x-session-token")
      expect(response.status).toBe(204)
      expect(response.headers["access-control-allow-origin"]).toBe(hostOrigin)
      expect(response.headers["access-control-allow-methods"]).toContain("POST")
      expect(response.headers["access-control-allow-headers"]).toBe("content-type,x-session-token")
    })

    it("reflects the caller origin on public routes, v1 and legacy", async () => {
      await createContext()
      for (const route of [PublicChatRoutes.getConfig, PublicChatLegacyRoutes.getConfig]) {
        const response = await request(app.getHttpServer())
          .get(route.getPath(pathParams()))
          .set("Connection", "close")
          .set("Origin", hostOrigin)
        expect(response.status).toBe(200)
        expect(response.headers["access-control-allow-origin"]).toBe(hostOrigin)
        expect(response.headers["access-control-allow-credentials"]).toBeUndefined()
      }
    })

    it("answers the preflight with the requested headers allowed", async () => {
      await createContext()
      const response = await request(app.getHttpServer())
        .options(PublicChatRoutes.getSession.getPath(pathParams()))
        .set("Connection", "close")
        .set("Origin", hostOrigin)
        .set("Access-Control-Request-Method", "GET")
        .set("Access-Control-Request-Headers", "x-session-token")
      expect(response.status).toBe(204)
      expect(response.headers["access-control-allow-origin"]).toBe(hostOrigin)
      expect(response.headers["access-control-allow-headers"]).toBe("x-session-token")
    })

    it("does not reflect arbitrary origins outside the public namespace", async () => {
      const response = await request(app.getHttpServer())
        .get("/organizations")
        .set("Connection", "close")
        .set("Origin", hostOrigin)
      expect(response.headers["access-control-allow-origin"]).toBeUndefined()
    })
  })
})
