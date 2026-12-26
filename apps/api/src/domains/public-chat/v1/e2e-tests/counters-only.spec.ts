import { type ConversationStorageDto, PublicChatRoutes } from "@bayes-platform/api-contracts"
import { afterAll } from "@jest/globals"
import { type INestApplication, Logger } from "@nestjs/common"
import { InMemorySpanExporter, SimpleSpanProcessor } from "@opentelemetry/sdk-trace-base"
import { NodeTracerProvider } from "@opentelemetry/sdk-trace-node"
import request from "supertest"
import type { App } from "supertest/types"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import { AISDKMockProvider } from "@/external/llm/ai-sdk/providers/ai-sdk-mock.provider"
import { createEmbedConfigWithSession } from "../../public-chat.factory"
import { PublicChatModule } from "../../public-chat.module"

/**
 * What leaves the database during a public conversation, for a workspace that keeps the text and
 * for one that keeps counters only. Each text of the turn carries a word found nowhere else.
 */
describe("PublicChat - a workspace that keeps counters only", () => {
  const QUESTION = "My name is Zephyrine"
  const FORM_VALUE = "Quillfeather"
  const ANSWER = "Noted, dear Marmaduke."
  const TITLE = "Request of Bartholomew"
  const TEXTS = ["Zephyrine", "Quillfeather", "Marmaduke", "Bartholomew"]

  const exporter = new InMemorySpanExporter()
  const tracerProvider = new NodeTracerProvider({
    spanProcessors: [new SimpleSpanProcessor(exporter)],
  })
  let app: INestApplication<App>
  let repositories: AllRepositories
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let mockProvider: AISDKMockProvider
  let logged: string[]

  beforeAll(async () => {
    tracerProvider.register()
    setup = await setupE2eTestDatabase({ additionalImports: [PublicChatModule] })
    repositories = setup.getAllRepositories()
    mockProvider = setup.module.get(AISDKMockProvider)
    app = setup.module.createNestApplication()
    await app.init()
  })

  beforeEach(async () => {
    await clearTestDatabase(setup.dataSource)
    exporter.reset()
    mockProvider.resetMock()
    logged = []
    for (const level of ["log", "warn", "error", "debug"] as const) {
      jest.spyOn(Logger.prototype, level).mockImplementation((...entries: unknown[]) => {
        logged.push(
          entries.map((entry) => (entry instanceof Error ? entry.stack : String(entry))).join(" "),
        )
      })
    }
  })

  afterEach(() => jest.restoreAllMocks())

  afterAll(async () => {
    await teardownE2eTestDatabase(setup)
    await app.close()
    await tracerProvider.shutdown()
  })

  const createContext = async (conversationStorage: ConversationStorageDto) => {
    const context = await createEmbedConfigWithSession(repositories)
    await repositories.projectRepository.update(context.project.id, { conversationStorage })
    await repositories.agentSettingsRepository.update(context.agentSettings.id, {
      fillFormEnabled: true,
      outputJsonSchema: { type: "object", properties: { fullName: { type: "string" } } },
    })
    return context
  }

  const send = async (
    { embedConfig, session, sessionToken }: Awaited<ReturnType<typeof createContext>>,
    content: string,
  ) =>
    request(app.getHttpServer())
      .post(
        PublicChatRoutes.streamReply.getPath({
          embedToken: embedConfig.embedToken,
          sessionId: session.id,
        }),
      )
      .send({ payload: { content } })
      .set("Connection", "close")
      .set("X-Session-Token", sessionToken)

  /** A form filled by a tool, an answer, then the classification with its title. */
  const runTurn = async (conversationStorage: ConversationStorageDto) => {
    const context = await createContext(conversationStorage)
    mockProvider.addToolCallTurn(context.agent.id, "fillForm", {
      formFields: { fullName: FORM_VALUE },
    })
    mockProvider.addTextTurn(context.agent.id, ANSWER)
    mockProvider.addObjectTurn(context.agent.id, { suggestedTitle: TITLE })
    const response = await send(context, QUESTION)
    expect(response.text).toContain(ANSWER)
    return context
  }

  const tracedText = () =>
    JSON.stringify(
      exporter
        .getFinishedSpans()
        .map(({ name, attributes, events, status }) => ({ name, attributes, events, status })),
    )
  const textsFoundIn = (output: string) => TEXTS.filter((text) => output.includes(text))

  it("traces the text of a conversation the workspace keeps", async () => {
    await runTurn("keep")

    expect(textsFoundIn(tracedText())).toEqual(TEXTS)
  })

  it("traces the timings and the tokens of a counters-only conversation, without its text", async () => {
    const { session } = await runTurn("counters_only")

    const spans = exporter.getFinishedSpans()
    expect(textsFoundIn(tracedText())).toEqual([])
    // The turn, its two steps, the tool call, and the classification are all still there.
    expect(spans.map((span) => span.name)).toEqual(
      expect.arrayContaining([
        "ai.streamText",
        "ai.streamText.doStream",
        "ai.toolCall",
        "ai.generateText",
      ]),
    )
    const step = spans.find((span) => span.name === "ai.streamText.doStream")
    expect(step?.attributes).toMatchObject({
      "ai.telemetry.metadata.agentSessionId": session.id,
      "ai.telemetry.metadata.currentTurn": 1,
      "ai.telemetry.metadata.contentRecorded": false,
      "ai.response.msToFinish": expect.any(Number),
      "ai.usage.inputTokens": expect.any(Number),
    })
    expect(textsFoundIn(logged.join("\n"))).toEqual([])
  })

  it("logs a rejected classification without the text it holds", async () => {
    const context = await createContext("counters_only")
    mockProvider.addTextTurn(context.agent.id, ANSWER)
    // A title that is not a string: the output is refused, and it quotes the conversation.
    mockProvider.addObjectTurn(context.agent.id, { suggestedTitle: { text: TITLE } })

    await send(context, QUESTION)

    expect(logged.join("\n")).toContain("classification output rejected")
    expect(textsFoundIn(logged.join("\n"))).toEqual([])
  })

  it("marks the conversation, so that its text is erased after the last message", async () => {
    const { session } = await runTurn("counters_only")

    const stored = await repositories.publicAgentSessionRepository.findOneByOrFail({
      id: session.id,
    })
    expect(stored.countersOnly).toBe(true)
  })

  it("answers 410 once the text is erased, as after the retention purge", async () => {
    const context = await createContext("counters_only")
    await repositories.publicAgentSessionRepository.update(context.session.id, {
      countersOnly: true,
      purgedAt: new Date(),
    })

    const response = await send(context, QUESTION)

    expect(response.status).toBe(410)
    expect(response.body.code).toBe("SESSION_EXPIRED")
    expect(await repositories.agentMessageRepository.count()).toBe(0)
  })
})
