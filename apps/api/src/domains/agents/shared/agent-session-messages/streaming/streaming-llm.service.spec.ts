import {
  AgentModel,
  type StreamEvent,
  type StreamEventPayload,
} from "@bayes-platform/api-contracts"
import { afterAll } from "@jest/globals"
import { v4 } from "uuid"
import type { LLMConfig, LLMProvider } from "@/common/interfaces/llm-provider.interface"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import type { ConversationAgentSession } from "@/domains/agents/conversation-agent-sessions/conversation-agent-session.entity"
import { conversationAgentSessionFactory } from "@/domains/agents/conversation-agent-sessions/conversation-agent-session.factory"
import type { AgentSettings } from "@/domains/agents/settings/agent-settings.entity"
import { AgentMessageAttachmentDocumentsService } from "@/domains/agents/shared/agent-session-messages/agent-message-attachment-documents.service"
import type { AgentSessionScope } from "@/domains/agents/shared/agent-session-messages/streaming/streaming-session.types"
import { PdfConverterClient } from "@/domains/documents/pdf-pages/pdf-converter.client"
import { PdfPageLimitExceededError } from "@/domains/documents/pdf-pages/pdf-page-limit-exceeded.error"
import {
  addFeature,
  createOrganizationWithAgent,
  createOrganizationWithAgentAndSubAgents,
} from "@/domains/organizations/organization.factory"
import { AISDKMockProvider } from "@/external/llm/ai-sdk/providers/ai-sdk-mock.provider"
import { AgentLlmRequestService } from "./agent-llm-request.service"
import { CONTEXT_WINDOW_EXCEEDED_MESSAGE } from "./stream-error-message"
import { StreamingModule } from "./streaming.module"
import { StreamingLlmService } from "./streaming-llm.service"

describe("StreamingLLMService", () => {
  let service: StreamingLlmService
  let agentLlmRequestService: AgentLlmRequestService
  let agentMessageAttachmentDocumentsService: AgentMessageAttachmentDocumentsService
  let pdfConverterClient: PdfConverterClient
  let mockProvider: AISDKMockProvider
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({
      additionalImports: [StreamingModule],
    })
    service = setup.module.get<StreamingLlmService>(StreamingLlmService)
    agentLlmRequestService = setup.module.get<AgentLlmRequestService>(AgentLlmRequestService)
    agentMessageAttachmentDocumentsService =
      setup.module.get<AgentMessageAttachmentDocumentsService>(
        AgentMessageAttachmentDocumentsService,
      )
    pdfConverterClient = setup.module.get<PdfConverterClient>(PdfConverterClient)
    mockProvider = setup.module.get(AISDKMockProvider)
  })

  afterAll(async () => {
    await teardownE2eTestDatabase(setup)
  })

  beforeEach(async () => {
    await clearTestDatabase(setup.dataSource)
    mockProvider.resetMock()
    repositories = setup.getAllRepositories()
  })

  const createContext = async () => {
    const { organization, project, agent, agentSettings } = await createOrganizationWithAgent(
      repositories,
      {
        agent: { type: "conversation" },
      },
    )
    return {
      connectScope: { organizationId: organization.id, projectId: project.id },
      agent,
      agentSettings,
    }
  }
  const createContextWithSession = async (agentSettingsOverrides?: Partial<AgentSettings>) => {
    const { organization, project, agent, agentSettings, conversationAgentSession } =
      await createOrganizationWithAgent(repositories, {
        agent: { type: "conversation" },
        agentSettings: agentSettingsOverrides,
        withLiveConversationAgentSession: true,
      })

    return {
      connectScope: { organizationId: organization.id, projectId: project.id },
      organization,
      project,
      agent,
      agentSettings,
      session: conversationAgentSession as ConversationAgentSession,
    }
  }

  const aggregateStream = async (
    generator: AsyncGenerator<StreamEvent, void, unknown>,
  ): Promise<{ fulltextStream: string; events: StreamEventPayload[] }> => {
    const events: StreamEventPayload[] = []
    let fulltextStream: string = ""
    for await (const event of generator) {
      const eventData = JSON.parse(event.data) as StreamEventPayload
      events.push(eventData)
      if (eventData.type === "chunk") {
        fulltextStream += eventData.content
      }
    }
    return { events, fulltextStream }
  }

  it("reuses a failed public turn but keeps repeated questions after success", async () => {
    const { connectScope, agent, agentSettings } = await createContext()
    const publicSessionId = v4()
    const notifyClient = jest.fn()

    const send = () =>
      service.streamPublicAgentResponse({
        connectScope,
        publicSessionId,
        agent,
        agentSettings,
        userContent: "Bonjour",
        notifyClient,
        sessionState: {
          metadataRecalculator: {
            recalculateSessionMetadataFromMessages: async ({
              selectedCategoryNames,
              suggestedTitle,
            }) => ({ suggestedTitle, selectedCategoryNames }),
          },
          activeAgent: {
            setActiveAgent: async () => undefined,
            clearActiveAgentIfCurrent: async () => undefined,
          },
        },
      })

    mockProvider.addErrorTurn(agent.id, new Error("Provider failed"))
    await expect(aggregateStream(send())).rejects.toThrow("Provider failed")
    const { events, fulltextStream } = await aggregateStream(send())
    const repo = repositories.agentMessageRepository
    const users = () => repo.countBy({ sessionId: publicSessionId, role: "user" })
    expect(await users()).toBe(1)
    expect(await repo.countBy({ sessionId: publicSessionId, status: "error" })).toBe(0)
    await aggregateStream(send())
    expect(await users()).toBe(2)
    expect(events.length).toBeGreaterThan(0)
    expect(fulltextStream).toBe(`Hello, I'm the stream default mock value!`)
  })
  it("streamAgentResponse", async () => {
    const { connectScope, agent, agentSettings, session } = await createContextWithSession()
    const notifyClient = jest.fn()

    const agentSessionScope: AgentSessionScope = {
      connectScope,
      session,
      agent,
      agentSettings,
    }

    const stream = service.streamAgentResponse({
      agentSessionScope,
      userContent: "Bonjour",
      notifyClient,
    })

    const { events, fulltextStream } = await aggregateStream(stream)
    expect(events.length).toBeGreaterThan(0)
    expect(fulltextStream).toBe(`Hello, I'm the stream default mock value!`)
  })
  describe("abortRepliesInFlight", () => {
    it("settles as aborted a reply still being written", async () => {
      const { connectScope, agent, agentSettings, session } = await createContextWithSession()

      const stream = service.streamAgentResponse({
        agentSessionScope: { connectScope, session, agent, agentSettings },
        userContent: "Bonjour",
        notifyClient: jest.fn(),
      })
      // The generator pauses on `start`: the reply is persisted and still streaming.
      const start = await stream.next()
      const { messageId } = JSON.parse((start.value as StreamEvent).data) as { messageId: string }

      await expect(service.abortRepliesInFlight()).resolves.toBe(1)

      const assistantMessage = await repositories.agentMessageRepository.findOneByOrFail({
        id: messageId,
      })
      expect(assistantMessage.status).toBe("aborted")
      await stream.return()
    })

    it("leaves a settled reply alone", async () => {
      const { connectScope, agent, agentSettings, session } = await createContextWithSession()

      await aggregateStream(
        service.streamAgentResponse({
          agentSessionScope: { connectScope, session, agent, agentSettings },
          userContent: "Bonjour",
          notifyClient: jest.fn(),
        }),
      )

      await expect(service.abortRepliesInFlight()).resolves.toBe(0)
      const assistantMessage = await repositories.agentMessageRepository.findOneOrFail({
        where: { sessionId: session.id, role: "assistant" },
      })
      expect(assistantMessage.status).toBe("completed")
    })
  })

  it("streamAgentResponse - emits an error event when the provider stream fails", async () => {
    const { connectScope, agent, agentSettings, session } = await createContextWithSession()
    const notifyClient = jest.fn()

    mockProvider.addErrorTurn(agent.id, new Error("Unsupported chat content part type: 'file'"))

    const stream = service.streamAgentResponse({
      agentSessionScope: { connectScope, session, agent, agentSettings },
      userContent: "Bonjour",
      notifyClient,
    })

    const events: StreamEventPayload[] = []
    await expect(
      (async () => {
        for await (const event of stream) {
          events.push(JSON.parse(event.data) as StreamEventPayload)
        }
      })(),
    ).rejects.toThrow("Unsupported chat content part type: 'file'")

    const errorEvent = events.find((event) => event.type === "error")
    expect(errorEvent).toMatchObject({ error: "Unsupported chat content part type: 'file'" })
    expect(events.find((event) => event.type === "end")).toBeUndefined()

    const assistantMessage = await repositories.agentMessageRepository.findOne({
      where: { sessionId: session.id, role: "assistant" },
    })
    expect(assistantMessage?.status).toBe("error")
    const build = jest.spyOn(agentLlmRequestService, "buildLLMRequest")
    await aggregateStream(
      service.streamAgentResponse({
        agentSessionScope: { connectScope, session, agent, agentSettings },
        userContent: "Bonjour",
        notifyClient,
        retryReplyId: assistantMessage?.id,
      }),
    )
    const history = build.mock.calls[0]?.[0].agentSessionScope.session.messages ?? []
    expect(history.filter((message) => message.role === "user")).toHaveLength(1)
    expect(history.some((message) => message.id === assistantMessage?.id)).toBe(false)
    build.mockRestore()
  })
  it("streamAgentResponse - shows a readable message when the model's context window overflows", async () => {
    const { connectScope, agent, agentSettings, session } = await createContextWithSession()
    const notifyClient = jest.fn()
    const consoleError = jest.spyOn(console, "error").mockImplementation(() => {})
    const providerMessage =
      "This model's maximum context length is 131072 tokens. However, you requested 16384 output tokens and your prompt contains at least 114689 input tokens"

    mockProvider.addErrorTurn(agent.id, new Error(providerMessage))

    const stream = service.streamAgentResponse({
      agentSessionScope: { connectScope, session, agent, agentSettings },
      userContent: "Bonjour",
      notifyClient,
    })

    const events: StreamEventPayload[] = []
    await expect(
      (async () => {
        for await (const event of stream) {
          events.push(JSON.parse(event.data) as StreamEventPayload)
        }
      })(),
    ).rejects.toThrow(providerMessage)

    // The user reads a readable message, the logs keep the provider wording
    // and the AI SDK no longer prints the failure through console.error.
    expect(events.find((event) => event.type === "error")).toMatchObject({
      error: CONTEXT_WINDOW_EXCEEDED_MESSAGE,
    })
    const assistantMessage = await repositories.agentMessageRepository.findOne({
      where: { sessionId: session.id, role: "assistant" },
    })
    expect(assistantMessage?.status).toBe("error")
    expect(assistantMessage?.content).toBe(CONTEXT_WINDOW_EXCEEDED_MESSAGE)
    expect(consoleError).not.toHaveBeenCalled()
    consoleError.mockRestore()
  })
  it("streamAgentResponse - with document - pdf", async () => {
    const { connectScope, agent, agentSettings, session } = await createContextWithSession()
    const notifyClient = jest.fn()

    const createdAttachmentDocument =
      await agentMessageAttachmentDocumentsService.createAttachmentDocument({
        attachmentDocumentId: "00000000-0000-4000-8000-000000000001",
        agentSessionId: session.id,
        connectScope,
        fields: {
          fileName: "attachment.pdf",
          mimeType: "application/pdf",
          size: 1234,
          storageRelativePath: `${connectScope.organizationId}/${connectScope.projectId}/attachment.pdf`,
        },
      })

    const agentSessionScope: AgentSessionScope = {
      connectScope,
      session,
      agent,
      agentSettings,
    }

    const stream = service.streamAgentResponse({
      agentSessionScope,
      userContent: "Bonjour",
      notifyClient,
      attachmentDocumentId: createdAttachmentDocument.id,
    })

    const { events, fulltextStream } = await aggregateStream(stream)
    expect(events.length).toBeGreaterThan(0)
    expect(fulltextStream).toBe(`Hello, I'm the stream default mock value!`)
  })

  it("streamAgentResponse - with document - jpg", async () => {
    const { connectScope, agent, agentSettings, session } = await createContextWithSession()
    const notifyClient = jest.fn()

    const createdAttachmentDocument =
      await agentMessageAttachmentDocumentsService.createAttachmentDocument({
        attachmentDocumentId: "00000000-0000-4000-8000-000000000001",
        agentSessionId: session.id,
        connectScope,
        fields: {
          fileName: "attachment.jpg",
          mimeType: "image/jpg",
          size: 1234,
          storageRelativePath: `${connectScope.organizationId}/${connectScope.projectId}/attachment.pdf`,
        },
      })

    const agentSessionScope: AgentSessionScope = {
      connectScope,
      session,
      agent,
      agentSettings,
    }

    const stream = service.streamAgentResponse({
      agentSessionScope,
      userContent: "Bonjour",
      notifyClient,
      attachmentDocumentId: createdAttachmentDocument.id,
    })

    const { events, fulltextStream } = await aggregateStream(stream)
    expect(events.length).toBeGreaterThan(0)
    expect(fulltextStream).toBe(`Hello, I'm the stream default mock value!`)
  })

  describe("buildLLMRequest - the chat interface section of the prompt", () => {
    const systemPromptOf = async (agentSessionScope: AgentSessionScope) => {
      const buildLLMConfig = jest.fn().mockReturnValue({} as LLMConfig)
      await agentLlmRequestService.buildLLMRequest({
        agentSessionScope,
        onToolExecute: () => undefined,
        getProviderForModel: jest.fn().mockReturnValue({} as LLMProvider),
        buildLLMConfig,
      })
      return String(buildLLMConfig.mock.calls[0]?.[0]?.systemPrompt)
    }

    it("explains the chat interface to the agent when its project has the flag", async () => {
      const { connectScope, project, agent, agentSettings, session } =
        await createContextWithSession()
      await addFeature({
        featureFlagRepository: repositories.featureFlagRepository,
        projectId: project.id,
        featureFlagKey: "chat-interface-prompt",
      })

      const systemPrompt = await systemPromptOf({ connectScope, session, agent, agentSettings })

      expect(systemPrompt).toContain("## The chat interface")
    })

    it("leaves it out of the prompt without the flag", async () => {
      const { connectScope, agent, agentSettings, session } = await createContextWithSession()

      const systemPrompt = await systemPromptOf({ connectScope, session, agent, agentSettings })

      expect(systemPrompt).not.toContain("## The chat interface")
    })
  })

  describe("buildLLMRequest - with a pdf document - Gemma/MedGemma image-only models", () => {
    afterEach(() => {
      jest.restoreAllMocks()
    })

    // Builds the LLM request the same way StreamingLLMService does (persist the
    // user message, reload the session, then hand it to
    // AgentLlmRequestService) without going through the LLM provider itself —
    // buildLLMRequest never calls the provider, so this exercises exactly the
    // attachment-handling logic under test.
    const buildLLMRequestForAttachment = async ({
      agentSessionScope,
      attachmentDocumentId,
    }: {
      agentSessionScope: AgentSessionScope
      attachmentDocumentId: string
    }) => {
      const { session: sessionWithUserMessage } = await service.prepareForStreaming({
        agentSessionScope,
        userContent: "Bonjour",
        attachmentDocumentId,
      })
      return agentLlmRequestService.buildLLMRequest({
        agentSessionScope: { ...agentSessionScope, session: sessionWithUserMessage },
        attachmentDocumentId,
        onToolExecute: () => undefined,
        getProviderForModel: jest.fn().mockReturnValue({} as LLMProvider),
        buildLLMConfig: jest.fn().mockReturnValue({} as LLMConfig),
      })
    }

    it("sends one image part per rendered page and caches the page count on the attachment row", async () => {
      const { connectScope, agent, agentSettings, session } = await createContextWithSession({
        model: AgentModel.Gemma4_26B,
      })
      const attachmentDocumentId = "00000000-0000-4000-8000-000000000010"
      const storageRelativePath = `${connectScope.organizationId}/${connectScope.projectId}/attachment.pdf`
      await agentMessageAttachmentDocumentsService.createAttachmentDocument({
        attachmentDocumentId,
        agentSessionId: session.id,
        connectScope,
        fields: {
          fileName: "attachment.pdf",
          mimeType: "application/pdf",
          size: 1234,
          storageRelativePath,
        },
      })

      const generatePdfPageImagesSpy = jest
        .spyOn(pdfConverterClient, "generatePdfPageImages")
        .mockResolvedValue(2)

      const { messages } = await buildLLMRequestForAttachment({
        agentSessionScope: { connectScope, session, agent, agentSettings },
        attachmentDocumentId,
      })

      const derivedPagesPrefix = `${connectScope.organizationId}/${connectScope.projectId}/derived/attachment/`
      const lastMessage = messages[messages.length - 1]
      if (lastMessage?.role !== "user") throw new Error("expected a user message")
      const pages = lastMessage.attachments
      expect(pages).toHaveLength(2)
      expect(pages[0]?.type).toBe("image")
      expect(String(pages[0]?.data)).toMatch(`${derivedPagesPrefix}page-1.png`)
      expect(pages[1]?.type).toBe("image")
      expect(String(pages[1]?.data)).toMatch(`${derivedPagesPrefix}page-2.png`)

      expect(generatePdfPageImagesSpy).toHaveBeenCalledWith({
        sourceObject: storageRelativePath,
        outputPrefix: derivedPagesPrefix,
      })

      const persistedAttachmentDocument =
        await repositories.agentMessageAttachmentDocumentRepository.findOne({
          where: { id: attachmentDocumentId },
        })
      expect(persistedAttachmentDocument?.pdfPageCount).toBe(2)
    })

    it("rejects with a user-facing error when the pdf exceeds the page limit", async () => {
      const { connectScope, agent, agentSettings, session } = await createContextWithSession({
        model: AgentModel.Gemma4_26B,
      })
      const attachmentDocumentId = "00000000-0000-4000-8000-000000000012"
      await agentMessageAttachmentDocumentsService.createAttachmentDocument({
        attachmentDocumentId,
        agentSessionId: session.id,
        connectScope,
        fields: {
          fileName: "attachment.pdf",
          mimeType: "application/pdf",
          size: 1234,
          storageRelativePath: `${connectScope.organizationId}/${connectScope.projectId}/attachment.pdf`,
        },
      })

      const generatePdfPageImagesSpy = jest
        .spyOn(pdfConverterClient, "generatePdfPageImages")
        .mockRejectedValue(new PdfPageLimitExceededError(25, 20))

      await expect(
        buildLLMRequestForAttachment({
          agentSessionScope: { connectScope, session, agent, agentSettings },
          attachmentDocumentId,
        }),
      ).rejects.toThrow("This PDF has 25 pages; the maximum is 20 pages.")
      expect(generatePdfPageImagesSpy).toHaveBeenCalledTimes(1)
    })

    it("signs the cached pages without re-rendering", async () => {
      const { connectScope, agent, agentSettings, session } = await createContextWithSession({
        model: AgentModel.Gemma4_26B,
      })
      const attachmentDocumentId = "00000000-0000-4000-8000-000000000011"
      const storageRelativePath = `${connectScope.organizationId}/${connectScope.projectId}/attachment.pdf`
      await agentMessageAttachmentDocumentsService.createAttachmentDocument({
        attachmentDocumentId,
        agentSessionId: session.id,
        connectScope,
        fields: {
          fileName: "attachment.pdf",
          mimeType: "application/pdf",
          size: 1234,
          storageRelativePath,
        },
      })
      await agentMessageAttachmentDocumentsService.updatePdfPageCount({
        attachmentDocumentId,
        connectScope,
        pdfPageCount: 2,
      })

      const generatePdfPageImagesSpy = jest.spyOn(pdfConverterClient, "generatePdfPageImages")

      const { messages } = await buildLLMRequestForAttachment({
        agentSessionScope: { connectScope, session, agent, agentSettings },
        attachmentDocumentId,
      })

      expect(generatePdfPageImagesSpy).not.toHaveBeenCalled()
      const lastMessage = messages[messages.length - 1]
      if (lastMessage?.role !== "user") throw new Error("expected a user message")
      expect(lastMessage.attachments).toHaveLength(2)
      expect(String(lastMessage.attachments[0]?.data)).toMatch(
        `${connectScope.organizationId}/${connectScope.projectId}/derived/attachment/page-1.png`,
      )
    })
  })

  it("streamAgentResponse - with fillForm-enabled sub-agent", async () => {
    const { organization, project, user, agent, agentSettings, subAgents } =
      await createOrganizationWithAgentAndSubAgents(repositories, {
        agent: { name: "MetaAgent", type: "conversation" },
        agentSettings: { model: AgentModel._Mock },
        subAgents: [
          {
            subAgent: { name: "SubAgentForm", type: "conversation" },
            subAgentSettings: {
              model: AgentModel._Mock,
              fillFormEnabled: true,
              outputJsonSchema: { type: "object", properties: { fullName: { type: "string" } } },
            },
            agentSubAgent: { toolName: "call_subAgentForm" },
          },
        ],
      })
    const subAgent = subAgents[0]!.subAgent

    const session = conversationAgentSessionFactory
      .transient({ organization, project, agent, user })
      .live()
      .build()
    await repositories.conversationAgentSessionRepository.save(session)

    mockProvider.addToolCallTurn(agent.id, "call_subAgentForm", {
      task: "Collect the user's form",
      context: "",
    })
    mockProvider.addTextTurn(agent.id, "parent_answer")
    mockProvider.addTextTurn(subAgent.id, "sub_answer")

    const agentSessionScope: AgentSessionScope = {
      connectScope: { organizationId: organization.id, projectId: project.id },
      session,
      agent,
      agentSettings,
    }
    const notifs: Extract<StreamEvent, { type: "notify_client" }>[] = []

    const stream = service.streamAgentResponse({
      agentSessionScope,
      userContent: "Bonjour",
      notifyClient: (event) => {
        notifs.push(event)
      },
    })

    const { events, fulltextStream } = await aggregateStream(stream)

    expect(events.length).toBeGreaterThan(0)
    expect(fulltextStream).toBe("parent_answer")

    const notifiedToolNames = notifs.map(
      (notif) => (JSON.parse(notif.data) as { toolName: string }).toolName,
    )
    expect(notifiedToolNames).toContain("call_subAgentForm")

    const toolMessages = await repositories.agentMessageRepository.find({
      where: { sessionId: session.id, role: "tool" },
    })
    expect(
      toolMessages.some((message) => message.toolCalls?.[0]?.name === "call_subAgentForm"),
    ).toBe(true)

    const calls = mockProvider.getCalls()
    const subAgentCall = calls.find((call) => call.agentId === subAgent.id)
    expect(subAgentCall?.prompt).toContain("Collect the user's form")
    const parentCalls = calls.filter((call) => call.agentId === agent.id)
    // 3 generations: sub-agent call, answer, and the post-turn
    // classification (structured output, no tools declared).
    expect(parentCalls).toHaveLength(3)
    expect(parentCalls[2]?.toolNames).toEqual([])
    expect(parentCalls[2]?.responseFormatSchema).toContain("suggestedTitle")
    expect(parentCalls[1]?.prompt).toContain("sub_answer")
  })

  it("streamAgentResponse - with fillForm-enabled sub-agent and conversation sub-agent", async () => {
    const { organization, project, user, agent, agentSettings, subAgents } =
      await createOrganizationWithAgentAndSubAgents(repositories, {
        agent: { name: "MetaAgent", type: "conversation" },
        agentSettings: { model: AgentModel._Mock },
        subAgents: [
          {
            subAgent: { name: "FormFiller", type: "conversation" },
            subAgentSettings: {
              model: AgentModel._Mock,
              fillFormEnabled: true,
              outputJsonSchema: {
                type: "object",
                properties: { forName: { type: "string" }, name: { type: "string" } },
              },
            },
            agentSubAgent: { toolName: "call_form" },
          },
          {
            subAgent: { name: "Completed", type: "conversation" },
            subAgentSettings: { model: AgentModel._Mock },
            agentSubAgent: { toolName: "call_completed" },
          },
        ],
      })
    const formFillerAgent = subAgents[0]!.subAgent
    const completedAgent = subAgents[1]!.subAgent

    await addFeature({
      featureFlagRepository: repositories.featureFlagRepository,
      projectId: project.id,
      featureFlagKey: "agent-orchestration",
    })

    const session = conversationAgentSessionFactory
      .transient({ organization, project, agent, user })
      .live()
      .build()
    await repositories.conversationAgentSessionRepository.save(session)

    const connectScope = { organizationId: organization.id, projectId: project.id }

    const runTurn = async (userContent: string) => {
      const agentSessionScope: AgentSessionScope = { connectScope, session, agent, agentSettings }
      const { fulltextStream } = await aggregateStream(
        service.streamAgentResponse({
          agentSessionScope,
          userContent,
          notifyClient: () => undefined,
        }),
      )
      return fulltextStream
    }

    mockProvider.addToolCallTurn(agent.id, "call_form", {
      task: "L'utilisateur dit bonjour. Démarre le remplissage du formulaire.",
      context: "",
    })
    mockProvider.addTextTurn(agent.id, "Bonjour. Quel est ton prénom ?")
    mockProvider.addTextTurn(formFillerAgent.id, "Le formulaire est vide. Demande le prénom.")

    expect(await runTurn("bonjour")).toBe("Bonjour. Quel est ton prénom ?")

    mockProvider.addToolCallTurn(agent.id, "call_form", {
      task: "L'utilisateur donne son prénom: John",
      context: "",
    })
    mockProvider.addTextTurn(agent.id, "Merci John. Quel est ton nom de famille ?")
    mockProvider.addToolCallTurn(formFillerAgent.id, "fillForm", {
      formFields: { forName: "John" },
    })
    mockProvider.addTextTurn(formFillerAgent.id, "Prénom enregistré (John). Il manque le nom.")

    expect(await runTurn("John")).toBe("Merci John. Quel est ton nom de famille ?")

    mockProvider.addToolCallTurn(agent.id, "call_form", {
      task: "L'utilisateur donne son nom: Doe",
      context: "",
    })
    mockProvider.addToolCallTurn(agent.id, "call_completed", {
      task: "Le formulaire est complet (John Doe). Souhaite la bienvenue.",
      context: "",
    })
    mockProvider.addTextTurn(agent.id, "Parfait John Doe, ton formulaire est complet !")
    mockProvider.addToolCallTurn(formFillerAgent.id, "fillForm", { formFields: { name: "Doe" } })
    mockProvider.addTextTurn(formFillerAgent.id, "Nom enregistré (Doe). Formulaire complet.")
    mockProvider.addTextTurn(completedAgent.id, "Bienvenue John Doe !")

    expect(await runTurn("Doe")).toBe("Parfait John Doe, ton formulaire est complet !")

    const formSubSession = await repositories.conversationAgentSessionRepository.findOne({
      where: { parentSessionId: session.id, agentId: formFillerAgent.id },
    })
    // The form the sub-agent fills lives in its sub-session, keyed by the sub-agent.
    const subSessionForm = await repositories.conversationFormRepository.findOneByOrFail({
      sessionId: formSubSession!.id,
      agentId: formFillerAgent.id,
    })
    expect(subSessionForm.state).toEqual({ forName: "John", name: "Doe" })

    const calls = mockProvider.getCalls()

    expect(
      calls.filter((call) => call.agentId === formFillerAgent.id).length,
    ).toBeGreaterThanOrEqual(3)
    const completedCalls = calls.filter((call) => call.agentId === completedAgent.id)
    expect(completedCalls).toHaveLength(1)
    expect(completedCalls[0]?.prompt).toContain("Le formulaire est complet")
  })
})
