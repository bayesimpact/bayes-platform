import { randomUUID } from "node:crypto"
import {
  DocumentsRagMode,
  EmbeddingModel,
  PublicChatRoutes,
  type StreamEventPayload,
} from "@bayes-platform/api-contracts"
import { afterAll } from "@jest/globals"
import type { INestApplication } from "@nestjs/common"
import request from "supertest"
import type { App } from "supertest/types"
import { parseSseDataEvents } from "@/common/test/sse.helpers"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import { agentFactory } from "@/domains/agents/agent.factory"
import { agentSettingsFactory } from "@/domains/agents/settings/agent.settings.factory"
import { agentSubAgentFactory } from "@/domains/agents/sub-agents/agent-sub-agent.factory"
import { createDocumentForProject } from "@/domains/documents/document.factory"
import { EmbedderService } from "@/domains/documents/embeddings/embedders/embedder.service"
import { ProjectEmbeddingModelsService } from "@/domains/documents/embeddings/project-embedding-models/project-embedding-models.service"
import { DocumentTag } from "@/domains/documents/tags/document-tag.entity"
import { documentTagFactory } from "@/domains/documents/tags/document-tag.factory"
import { addFeature } from "@/domains/organizations/organization.factory"
import { AISDKMockProvider } from "@/external/llm/ai-sdk/providers/ai-sdk-mock.provider"
import { createEmbedConfigWithSession } from "../../public-chat.factory"
import { PublicChatModule } from "../../public-chat.module"

describe("PublicChat - streamReply and streamMessages", () => {
  let app: INestApplication<App>
  let repositories: AllRepositories
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>

  let embedToken: string
  let sessionId: string
  let sessionToken: string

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
    sessionToken = randomUUID()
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

  /** The stream the widget calls: a POST with the message in the body. */
  const rawSubject = (body: unknown) =>
    request(app.getHttpServer())
      .post(PublicChatRoutes.streamReply.getPath({ embedToken, sessionId }))
      .send(body as object)
      .set("Connection", "close")
      .set("X-Session-Token", sessionToken)

  const subject = (content: string) => rawSubject({ payload: { content } })

  /** The deprecated stream, still served to integrators: a GET with the message in `?q=`. */
  const getSubject = (content: string) =>
    request(app.getHttpServer())
      .get(`/public/v1/agents/${embedToken}/sessions/${sessionId}/messages/stream`)
      .query({ q: JSON.stringify({ payload: { content } }) })
      .set("Connection", "close")
      .set("X-Session-Token", sessionToken)

  const streamedText = (text: string) =>
    parseSseDataEvents<StreamEventPayload>(text)
      .filter((event) => event.type === "chunk")
      .map((event) => event.content)
      .join("")

  it("keeps lookups separate for two public sessions of the same tagged agent", async () => {
    const { organization, project, agent, agentSettings } = await createContext()
    const tags = setup.getRepository(DocumentTag)
    const makeTag = (name: string) =>
      tags.save(documentTagFactory.transient({ organization, project }).build({ name }))
    const corpus = await makeTag("public")
    agent.documentTags = [corpus]
    await repositories.agentRepository.save(agent)
    await repositories.agentSettingsRepository.update(agentSettings.id, {
      instructions: "Search only {{retrieval_scope}}.",
      documentsRagMode: DocumentsRagMode.Tags,
    })
    const model = EmbeddingModel.GeminiEmbedding001
    const seed = async (area: string) => {
      const scoped = await makeTag(`scope:${area}`)
      const doc = await createDocumentForProject({
        repositories,
        organization,
        project,
        params: { document: { embeddingStatus: "completed", tags: [corpus, scoped] } },
      })
      const chunk = randomUUID()
      await setup.dataSource.query(
        "INSERT INTO document_chunk (id, organization_id, project_id, document_id, content, embed_text, chunk_index) VALUES ($1,$2,$3,$4,$5,$5,0)",
        [chunk, organization.id, project.id, doc.id, `Public office in ${area}`],
      )
      await setup.dataSource.query(
        "INSERT INTO document_chunk_embedding (id, organization_id, project_id, document_chunk_id, model_name, embedding) VALUES ($1,$2,$3,$4,$5,$6::vector)",
        [randomUUID(), organization.id, project.id, chunk, model, "[1,0]"],
      )
      return doc.id
    }
    const east = await seed("area:east")
    const west = await seed("area:west")
    const provider = setup.module.get(AISDKMockProvider)
    const models = jest
      .spyOn(setup.module.get(ProjectEmbeddingModelsService), "listCompletedModelNames")
      .mockResolvedValue([model])
    const embed = jest
      .spyOn(setup.module.get(EmbedderService), "embedQuery")
      .mockResolvedValue([1, 0])
    const endpoint = `/public/v1/agents/${embedToken}/sessions`
    const start = async (area: string) => {
      const result = await request(app.getHttpServer())
        .post(endpoint)
        .send({ payload: { variables: { retrieval_scope: area } } })
        .expect(201)
      return result.body.data as { sessionId: string; sessionToken: string }
    }
    try {
      const first = await start("area:east")
      const second = await start("area:west")
      expect(first.sessionId).not.toBe(second.sessionId)
      for (const [session, expected] of [
        [first, east],
        [second, west],
      ] as const) {
        provider.resetMock()
        provider.addToolCallTurn(agent.id, "lookup_knowledge_base", { query: "Public office" })
        provider.addTextTurn(agent.id, "Found.")
        provider.addObjectTurn(agent.id, { suggestedTitle: null })
        const path = `${endpoint}/${session.sessionId}`
        await request(app.getHttpServer())
          .post(`${path}/messages/stream`)
          .set("X-Session-Token", session.sessionToken)
          .send({ payload: { content: "Show offices in both areas." } })
          .expect(200)
        const result = await request(app.getHttpServer())
          .get(path)
          .set("X-Session-Token", session.sessionToken)
          .expect(200)
        expect(result.body.data.agentId).toBe(agent.id)
        const reply = await repositories.agentMessageRepository.findOneByOrFail({
          sessionId: session.sessionId,
          role: "assistant",
        })
        expect(reply.status).toBe("completed")
        const lookups = reply.toolCalls?.filter((call) => call.name === "lookup_knowledge_base")
        expect(lookups).toEqual([
          expect.objectContaining({
            arguments: expect.objectContaining({ documentIds: [expected] }),
          }),
        ])
        expect(result.body.data.messages).toContainEqual(
          expect.objectContaining({ id: reply.id, toolCalls: reply.toolCalls }),
        )
      }
    } finally {
      models.mockRestore()
      embed.mockRestore()
      provider.resetMock()
    }
  })

  it("should stream the response", async () => {
    await createContext()

    const response = await subject("Hello")
    expect(response.status).toBe(200)
    expect(response.headers["content-type"]).toMatch(/^text\/event-stream/)
    expect(streamedText(response.text)).toBe("Hello, I'm the stream default mock value!")

    const userMessages = await repositories.agentMessageRepository.findBy({
      sessionId,
      role: "user",
    })
    expect(userMessages.map((message) => message.content)).toEqual(["Hello"])
  })

  it("still streams the response on the deprecated GET with the message in the URL", async () => {
    await createContext()

    const response = await getSubject("Hello")
    expect(response.status).toBe(200)
    expect(streamedText(response.text)).toBe("Hello, I'm the stream default mock value!")
  })

  it("answers a body without a payload object with one error event inside the stream", async () => {
    await createContext()

    for (const body of [{}, { payload: null }, { payload: { content: 42 } }]) {
      const response = await rawSubject(body)
      expect(response.status).toBe(200)
      expect(parseSseDataEvents<StreamEventPayload>(response.text)).toEqual([
        { type: "error", messageId: "", error: "Invalid request body" },
      ])
    }
    expect(await repositories.agentMessageRepository.count()).toBe(0)
  })

  it("does not read a message sent in the URL of the POST", async () => {
    await createContext()

    const response = await request(app.getHttpServer())
      .post(PublicChatRoutes.streamReply.getPath({ embedToken, sessionId }))
      .query({ q: JSON.stringify({ payload: { content: "Hello" } }) })
      .set("Connection", "close")
      .set("X-Session-Token", sessionToken)

    expect(parseSseDataEvents<StreamEventPayload>(response.text)).toEqual([
      { type: "error", messageId: "", error: "Invalid request body" },
    ])
    expect(await repositories.agentMessageRepository.count()).toBe(0)
  })

  it("persists the classified title and categories on the PUBLIC session (#616)", async () => {
    const { agent, session } = await createContext()
    const category = await repositories.agentSessionCategoryRepository.save(
      repositories.agentSessionCategoryRepository.create({ agentId: agent.id, name: "Billing" }),
    )

    const mockProvider = setup.module.get(AISDKMockProvider)
    mockProvider.resetMock()
    // Generation 1: the answer. Generation 2: the post-turn classification.
    mockProvider.addTextTurn(agent.id, "Here you go.")
    mockProvider.addObjectTurn(agent.id, {
      suggestedTitle: "Invoice question",
      categoryNames: ["Billing"],
    })

    const response = await subject("My invoice looks wrong")
    expect(response.status).toBe(200)

    const updatedSession = await repositories.publicAgentSessionRepository.findOneByOrFail({
      id: session.id,
    })
    expect(updatedSession.title).toBe("Invoice question")
    const sessionCategories = await repositories.publicAgentSessionCategoryRepository.findBy({
      publicAgentSessionId: session.id,
    })
    expect(sessionCategories).toHaveLength(1)
    expect(sessionCategories[0]?.agentSessionCategoryId).toBe(category.id)
  })

  it("accumulates fillForm state on the PUBLIC session across turns (#616)", async () => {
    const { agent, agentSettings, session } = await createContext()
    await repositories.agentSettingsRepository.update(agentSettings.id, {
      fillFormEnabled: true,
      outputJsonSchema: {
        type: "object",
        properties: { fullName: { type: "string" }, city: { type: "string" } },
      },
    })

    const mockProvider = setup.module.get(AISDKMockProvider)
    mockProvider.resetMock()
    // Turn 1: fill fullName, then answer, then the post-turn classification.
    mockProvider.addToolCallTurn(agent.id, "fillForm", { formFields: { fullName: "Ada" } })
    mockProvider.addTextTurn(agent.id, "Noted!")
    mockProvider.addObjectTurn(agent.id, { suggestedTitle: null })
    const firstResponse = await subject("My name is Ada")
    expect(firstResponse.status).toBe(200)

    // Public sessions own their forms like Studio sessions do, in conversation_form.
    const readForm = () =>
      repositories.conversationFormRepository.findOneByOrFail({
        sessionId: session.id,
        agentId: agent.id,
      })
    expect((await readForm()).state).toEqual({ fullName: "Ada" })

    // Turn 2: fill city — the state must accumulate, not reset.
    mockProvider.addToolCallTurn(agent.id, "fillForm", { formFields: { city: "Paris" } })
    mockProvider.addTextTurn(agent.id, "Saved!")
    mockProvider.addObjectTurn(agent.id, { suggestedTitle: null })
    const secondResponse = await subject("I live in Paris")
    expect(secondResponse.status).toBe(200)

    expect((await readForm()).state).toEqual({ fullName: "Ada", city: "Paris" })
  })

  it("answers with the last published revision, not the newer draft (#636)", async () => {
    const { organization, project, agent, agentSettings, session } = await createContext()
    const draftSettings = await repositories.agentSettingsRepository.save(
      agentSettingsFactory
        .draft()
        .transient({ organization, project, agent })
        .build({ revision: agentSettings.revision + 1 }),
    )

    const response = await subject("Hello")
    expect(response.status).toBe(200)

    const messages = await repositories.agentMessageRepository.find({
      where: { sessionId: session.id },
    })
    expect(messages.length).toBeGreaterThan(0)
    for (const message of messages) {
      expect(message.agentSettingsId).toBe(agentSettings.id)
      expect(message.agentSettingsId).not.toBe(draftSettings.id)
    }
  })

  it("answers an empty message with one error event inside the stream", async () => {
    await createContext()

    const response = await subject("")
    expect(response.status).toBe(200)
    expect(parseSseDataEvents<StreamEventPayload>(response.text)).toEqual([
      { type: "error", messageId: "", error: "User content must not be empty" },
    ])
  })

  it("should return 401 when invalid token", async () => {
    await createContext()
    sessionToken = "invalid_token"

    const response = await subject("Hello")
    expect(response.status).toBe(401)
  })

  it("should return 410 SESSION_EXPIRED when the retention purge emptied the session", async () => {
    const { session } = await createContext()
    await repositories.publicAgentSessionRepository.update(session.id, { purgedAt: new Date() })

    const response = await subject("Hello")
    expect(response.status).toBe(410)
    expect(response.body.code).toBe("SESSION_EXPIRED")
  })

  it("streams a handoff as one reply: the hand-over sentence and the sub-agent's first question", async () => {
    const { organization, project, agent, session } = await createContext()
    const child = await repositories.agentRepository.save(
      agentFactory.transient({ organization, project }).build({
        name: "Form Filler",
        type: "conversation",
      }),
    )
    const childSettings = await repositories.agentSettingsRepository.save(
      agentSettingsFactory
        .production()
        .transient({ organization, project, agent: child })
        .build({
          fillFormEnabled: true,
          outputJsonSchema: { type: "object", properties: { fullName: { type: "string" } } },
        }),
    )
    await repositories.agentSubAgentRepository.save(
      agentSubAgentFactory
        .transient({ organization, project, parentAgent: agent, childAgent: child })
        .tool({ toolName: "take_over_form", description: "When the visitor wants to enroll." })
        .handoff()
        .build(),
    )
    await addFeature({
      featureFlagRepository: repositories.featureFlagRepository,
      projectId: project.id,
      featureFlagKey: "agent-orchestration",
    })

    const mockProvider = setup.module.get(AISDKMockProvider)
    mockProvider.resetMock()
    mockProvider.addToolCallTurn(agent.id, "take_over_form", {})
    mockProvider.addTextTurn(agent.id, "I hand you over.")
    mockProvider.addObjectTurn(agent.id, { suggestedTitle: null })
    mockProvider.addTextTurn(child.id, "Hello, what is your name?")
    mockProvider.addObjectTurn(child.id, { suggestedTitle: null })

    const response = await subject("I want to enroll")
    expect(response.status).toBe(200)
    const events = parseSseDataEvents<StreamEventPayload>(response.text)
    // The public contract: one start, one end per request, whatever the platform ran.
    expect(events.filter((event) => event.type === "start")).toHaveLength(1)
    const endEvents = events.filter((event) => event.type === "end")
    expect(endEvents).toHaveLength(1)
    expect(endEvents[0]).toMatchObject({
      fullContent: "I hand you over.\n\nHello, what is your name?",
    })
    expect(events.at(-1)?.type).toBe("end")

    // The session now routes the visitor's messages to the sub-agent, and each
    // reply is stored on its own, attributed to the agent that wrote it.
    const updatedSession = await repositories.publicAgentSessionRepository.findOneByOrFail({
      id: session.id,
    })
    expect(updatedSession.activeAgentId).toBe(child.id)
    const replies = await repositories.agentMessageRepository.find({
      where: { sessionId: session.id, role: "assistant" },
      order: { createdAt: "ASC" },
    })
    expect(replies.map((reply) => reply.agentSettingsId)).toEqual([
      expect.any(String),
      childSettings.id,
    ])
  })
})
