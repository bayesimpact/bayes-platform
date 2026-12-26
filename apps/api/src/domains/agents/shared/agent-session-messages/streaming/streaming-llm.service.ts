import type { StreamEvent, StreamEventPayload } from "@bayes-platform/api-contracts"
import {
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from "@nestjs/common"
import { InjectRepository } from "@nestjs/typeorm"
import type { Repository } from "typeorm/repository/Repository"
import { v4 } from "uuid"
import { ConnectRepository } from "@/common/entities/connect-repository"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { TransactionService } from "@/common/transaction/transaction.service"
import type { Agent } from "@/domains/agents/agent.entity"
import { ConversationAgentSession } from "@/domains/agents/conversation-agent-sessions/conversation-agent-session.entity"
import type { AgentSettings } from "@/domains/agents/settings/agent-settings.entity"
import { LlmServiceBase } from "@/external/llm"
import { LLM_PROVIDERS, type LlmProviders } from "@/external/llm/llm.module"
import { AgentMessage } from "../agent-message.entity"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { AgentMessageRepository } from "../agent-message.repository"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { AgentMessageAttachmentDocumentsService } from "../agent-message-attachment-documents.service"
import { recoverAbortedStreams, throttleHeartbeat } from "../stream-recovery"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { AgentLlmRequestService } from "./agent-llm-request.service"
import { userFacingStreamErrorMessage } from "./stream-error-message"
import type { AgentSessionScope, PublicStreamingSessionProxy } from "./streaming-session.types"
import { createCitationStreamSplitter } from "./tools/inline-citations"
import type { SessionStateTarget } from "./tools/session-state-target"
import type { ToolExecutionLog } from "./tools/tool-execution-log"

type NotifyClient = (event: Extract<StreamEvent, { type: "notify_client" }>) => void

@Injectable()
export class StreamingLlmService extends LlmServiceBase {
  private readonly logger = new Logger(StreamingLlmService.name)
  private readonly agentMessageRepository: Repository<AgentMessage>
  private readonly agentMessageConnectRepository: ConnectRepository<AgentMessage>
  private readonly conversationAgentSessionRepository: Repository<ConversationAgentSession>
  /**
   * Replies this process is writing, by message id. A reply is removed once its stream ends,
   * whatever the outcome; what is left when the process exits is settled by
   * {@link abortRepliesInFlight}.
   */
  private readonly repliesInFlight = new Map<string, RequiredConnectScope>()

  constructor(
    private readonly transactionService: TransactionService,
    private readonly messages: AgentMessageRepository,
    private readonly agentLlmRequestService: AgentLlmRequestService,
    private readonly attachmentDocumentsService: AgentMessageAttachmentDocumentsService,

    @InjectRepository(ConversationAgentSession)
    conversationAgentSessionRepository: Repository<ConversationAgentSession>,

    @InjectRepository(AgentMessage)
    agentMessageRepository: Repository<AgentMessage>,

    @Inject(LLM_PROVIDERS)
    llmProviders: LlmProviders,
  ) {
    super(llmProviders)

    this.conversationAgentSessionRepository = conversationAgentSessionRepository

    this.agentMessageRepository = agentMessageRepository
    this.agentMessageConnectRepository = new ConnectRepository(
      agentMessageRepository,
      "agentMessage",
    )
  }
  /**
   * Streams an agent response for a session.
   * Handles the full flow: persist before, stream, persist after.
   */
  async *streamAgentResponse({
    agentSessionScope,
    userContent,
    attachmentDocumentId,
    retryReplyId,
    notifyClient,
    persistUserMessage = true,
  }: {
    agentSessionScope: AgentSessionScope
    userContent: string
    attachmentDocumentId?: string
    retryReplyId?: string
    notifyClient: NotifyClient
    /**
     * False for a turn the user did not type (a handoff's next turn, see
     * handoff-turn-loop.ts): `userContent` reaches the model as a trigger and
     * is never stored nor shown.
     */
    persistUserMessage?: boolean
  }): AsyncGenerator<StreamEvent, void, unknown> {
    const {
      session: updatedSession,
      assistantMessageId,
      attachmentDocumentId: turnAttachmentDocumentId,
    } = await this.prepareForStreaming({
      agentSessionScope,
      userContent,
      attachmentDocumentId,
      retryReplyId,
      persistUserMessage,
    })

    // Update the session in the agentSessionScope to reflect the latest state after preparing for streaming
    agentSessionScope.session = updatedSession
    this.repliesInFlight.set(assistantMessageId, agentSessionScope.connectScope)

    yield this.sseEvent({ type: "start", messageId: assistantMessageId })

    let fullContent = ""
    let mcpClose: (() => Promise<void>) | undefined
    const onProgress = this.progressHeartbeat({
      connectScope: agentSessionScope.connectScope,
      assistantMessageId,
    })

    try {
      const llmRequest = await this.agentLlmRequestService.buildLLMRequest({
        agentSessionScope,
        attachmentDocumentId: turnAttachmentDocumentId,
        syntheticUserContent: persistUserMessage ? undefined : userContent,
        assistantMessageId,
        onToolExecute: async (toolExecution) => {
          await this.persistToolExecutionAndNotifyClient({
            agentSessionScope,
            assistantMessageId,
            notifyClient,
            toolExecution,
          })
        },
        getProviderForModel: this.getProviderForModel,
        buildLLMConfig: this.buildLLMConfig,
      })
      mcpClose = llmRequest.mcpClose

      const chunks = this.getProviderForModel(llmRequest.config.model).streamChatResponse(
        llmRequest,
      )
      for await (const rawChunk of chunks) {
        const chunk = llmRequest.citations.feed(rawChunk)
        onProgress()
        if (chunk === "") continue
        fullContent += chunk
        yield this.sseEvent({ type: "chunk", content: chunk, messageId: assistantMessageId })
      }
      const tail = llmRequest.citations.flush()
      if (tail !== "") {
        fullContent += tail
        yield this.sseEvent({ type: "chunk", content: tail, messageId: assistantMessageId })
      }

      await this.finalizeStreaming({
        sessionId: updatedSession.id,
        assistantMessageId,
        fullContent,
      })

      // Post-turn step: sources, title and categories (ADR 0016). The reply
      // is already persisted; this only adds tool logs and session metadata.
      await llmRequest.classifyTurn({ answerText: fullContent })

      yield this.sseEvent({ type: "end", messageId: assistantMessageId, fullContent })
    } catch (error) {
      const errorMessage = userFacingStreamErrorMessage(error)

      await this.markStreamingError({
        sessionId: updatedSession.id,
        assistantMessageId,
        errorMessage,
      })

      yield this.sseEvent({ type: "error", messageId: assistantMessageId, error: errorMessage })

      throw error
    } finally {
      this.repliesInFlight.delete(assistantMessageId)
      await mcpClose?.()
    }
  }

  /**
   * Streams an agent response for a public (anonymous) session.
   * Bypasses the ConversationAgentSession lookup and works directly with the
   * public_agent_session row and agent_message table.
   */
  async *streamPublicAgentResponse({
    connectScope,
    publicSessionId,
    agent,
    agentSettings,
    userContent,
    notifyClient,
    sessionState,
    externalVisitorId,
    promptVariables,
    promptVariableDefaults,
    countersOnly = false,
    handoff,
    persistUserMessage = true,
    inlineCitations = false,
  }: {
    connectScope: RequiredConnectScope
    publicSessionId: string
    agent: Agent
    agentSettings: AgentSettings
    userContent: string
    notifyClient: NotifyClient
    /** Set when `agent` answers as the active sub-agent of a handoff. */
    handoff?: AgentSessionScope["handoff"]
    /** False for a handoff's next turn: `userContent` is a trigger, not stored (see handoff-turn-loop.ts). */
    persistUserMessage?: boolean
    /** Public API `citations: "inline"`: stream the citation markers, store the text without them. */
    inlineCitations?: boolean
    /**
     * Public persistence target (PublicAgentSessionsService), provided by
     * the public-chat domain — agents must not import it (domain cycle).
     */
    sessionState: SessionStateTarget
    /** Identifier the embedding page attached to the session, if any. */
    externalVisitorId?: string | null
    /** {{variables}} resolved at session creation and stored on the session row. */
    promptVariables?: Record<string, string> | null
    /** Defaults of the agent's published settings, re-read at turn time. */
    promptVariableDefaults?: Record<string, string> | null
    /** The session keeps counters only (public_agent_session.counters_only). */
    countersOnly?: boolean
  }): AsyncGenerator<StreamEvent, void, unknown> {
    await recoverAbortedStreams({
      agentMessageConnectRepository: this.agentMessageConnectRepository,
      connectScope,
      sessionId: publicSessionId,
    })

    // The public stream has no retry field. An identical prompt immediately after a
    // failed answer resumes it. Identical prompts after a success remain separate turns.
    const replacement = persistUserMessage
      ? await this.retryFailedReply(connectScope, publicSessionId, agentSettings.id, userContent)
      : undefined
    if (persistUserMessage && !replacement) {
      await this.agentMessageConnectRepository.createAndSave(connectScope, {
        sessionId: publicSessionId,
        agentSettingsId: agentSettings.id,
        role: "user",
        content: userContent,
        status: null,
        startedAt: null,
        completedAt: null,
        toolCalls: null,
        attachmentDocumentId: null,
      })
    }

    const assistantMessageId = replacement ?? v4()
    if (!replacement) {
      await this.agentMessageConnectRepository.createAndSave(connectScope, {
        id: assistantMessageId,
        sessionId: publicSessionId,
        agentSettingsId: agentSettings.id,
        role: "assistant",
        content: "",
        status: "streaming",
        startedAt: new Date(),
        completedAt: null,
        toolCalls: null,
      })
    }
    this.repliesInFlight.set(assistantMessageId, connectScope)

    yield this.sseEvent({ type: "start", messageId: assistantMessageId })

    const messages = await this.agentMessageRepository.find({
      where: { sessionId: publicSessionId },
      order: { createdAt: "ASC" },
    })

    const sessionProxy: PublicStreamingSessionProxy = {
      id: publicSessionId,
      traceId: publicSessionId,
      organizationId: connectScope.organizationId,
      externalVisitorId,
      messages,
      persistsForms: true,
      variables: promptVariables,
      variableDefaults: promptVariableDefaults,
      countersOnly,
    }

    let mcpClose: (() => Promise<void>) | undefined
    const onProgress = this.progressHeartbeat({ connectScope, assistantMessageId })

    try {
      const agentSessionScope: AgentSessionScope = {
        session: sessionProxy,
        agent,
        agentSettings,
        connectScope,
        handoff,
      }
      const llmRequest = await this.agentLlmRequestService.buildLLMRequest({
        agentSessionScope,
        sessionState,
        syntheticUserContent: persistUserMessage ? undefined : userContent,
        assistantMessageId,
        onToolExecute: async (toolExecution) => {
          await this.persistToolExecutionAndNotifyClient({
            agentSessionScope,
            assistantMessageId,
            notifyClient,
            toolExecution,
          })
        },
        getProviderForModel: this.getProviderForModel,
        buildLLMConfig: this.buildLLMConfig,
      })
      mcpClose = llmRequest.mcpClose

      const chunks = this.getProviderForModel(llmRequest.config.model).streamChatResponse(
        llmRequest,
      )
      // Inline mode streams the raw text, markers included; the stored text stays stripped.
      const splitter = createCitationStreamSplitter({
        citations: llmRequest.citations,
        inlineCitations,
      })
      for await (const rawChunk of chunks) {
        const chunk = splitter.feed(rawChunk)
        onProgress()
        if (chunk === "") continue
        yield this.sseEvent({ type: "chunk", content: chunk, messageId: assistantMessageId })
      }
      const tail = splitter.flush()
      if (tail !== "") {
        yield this.sseEvent({ type: "chunk", content: tail, messageId: assistantMessageId })
      }
      const fullContent = splitter.storedText()

      await this.updateMessageStatusWithIds({
        id: assistantMessageId,
        sessionId: publicSessionId,
        status: "completed",
        content: fullContent,
      })

      await llmRequest.classifyTurn({ answerText: fullContent })

      yield this.sseEvent({
        type: "end",
        messageId: assistantMessageId,
        fullContent: splitter.streamedText(),
      })
    } catch (error) {
      const errorMessage = userFacingStreamErrorMessage(error)

      await this.updateMessageStatusWithIds({
        id: assistantMessageId,
        sessionId: publicSessionId,
        status: "error",
        content: errorMessage,
      })

      yield this.sseEvent({ type: "error", messageId: assistantMessageId, error: errorMessage })
      throw error
    } finally {
      this.repliesInFlight.delete(assistantMessageId)
      await mcpClose?.()
    }
  }

  /**
   * Settles as aborted the replies this process is still writing. Called when a shutdown gives
   * up waiting for the streams in flight: the process exits right after, and a reply left
   * streaming would show as a spinner after a reload until the recovery sweep catches it (see
   * `STREAM_TIMEOUT_MS`). Only a row still streaming is touched, so a reply that settled in the
   * meantime keeps its outcome.
   */
  async abortRepliesInFlight(): Promise<number> {
    const replies = [...this.repliesInFlight]
    const settled = await Promise.all(
      replies.map(([id, connectScope]) =>
        this.agentMessageConnectRepository.updateManyBy({
          connectScope,
          where: { id, status: "streaming" },
          fields: { status: "aborted" },
        }),
      ),
    )
    this.repliesInFlight.clear()
    return settled.reduce((total, affected) => total + affected, 0)
  }

  /**
   * Touches the streaming message as the answer progresses, so a long turn is not taken for an
   * orphaned one by the recovery sweep (see `isStreamStale`), while a hung one is. Tool runs
   * write the row on their own. Only a row still streaming is touched: a late write must not
   * disturb a settled message. The write is not awaited, so it never slows the stream down.
   */
  private progressHeartbeat({
    connectScope,
    assistantMessageId,
  }: {
    connectScope: RequiredConnectScope
    assistantMessageId: string
  }): () => void {
    return throttleHeartbeat(() => {
      this.agentMessageConnectRepository
        .updateManyBy({
          connectScope,
          where: { id: assistantMessageId, status: "streaming" },
          fields: { updatedAt: new Date() },
        })
        .catch((error: unknown) => {
          this.logger.warn(`Heartbeat failed for message ${assistantMessageId}`, error)
        })
    })
  }

  private sseEvent<T extends StreamEventPayload["type"]>(
    payload: Extract<StreamEventPayload, { type: T }>,
  ): Extract<StreamEvent, { type: T }> {
    return { data: JSON.stringify(payload) } as Extract<StreamEvent, { type: T }>
  }

  /**
   * Finds a session by ID and recovers aborted streams
   */
  async findSessionById({
    sessionId,
  }: {
    sessionId: string
  }): Promise<ConversationAgentSession | null> {
    const session = await this.conversationAgentSessionRepository.findOne({
      where: { id: sessionId },
      relations: ["messages"],
      order: { messages: { createdAt: "ASC" } },
    })

    if (!session) {
      return null
    }

    // Recover aborted streams
    await recoverAbortedStreams({
      agentMessageConnectRepository: this.agentMessageConnectRepository,
      connectScope: { organizationId: session.organizationId, projectId: session.projectId },
      sessionId,
    })

    // Reload session with updated messages
    return this.conversationAgentSessionRepository.findOne({
      where: { id: sessionId },
      relations: ["messages"],
      order: { messages: { createdAt: "ASC" } },
    })
  }

  /**
   * Prepares session for streaming
   * Persists user message + empty assistant message with status "streaming"
   *
   * Returns the attachment the turn actually carries: the given one, or a copy of it when it
   * already belongs to an earlier message (see {@link attachmentForTurn}).
   */
  async prepareForStreaming({
    agentSessionScope,
    attachmentDocumentId,
    retryReplyId,
    userContent,
    persistUserMessage = true,
  }: {
    agentSessionScope: AgentSessionScope
    attachmentDocumentId?: string
    retryReplyId?: string
    userContent: string
    persistUserMessage?: boolean
  }): Promise<{
    session: ConversationAgentSession
    assistantMessageId: string
    attachmentDocumentId?: string
  }> {
    const { session, connectScope } = agentSessionScope
    const sessionId = session.id
    const agentSettingsId = agentSessionScope.agentSettings.id

    if (retryReplyId && persistUserMessage) {
      await recoverAbortedStreams({
        agentMessageConnectRepository: this.agentMessageConnectRepository,
        connectScope,
        sessionId,
      })
      const assistantMessageId = await this.retryFailedReply(
        connectScope,
        sessionId,
        agentSettingsId,
        userContent,
        retryReplyId,
        attachmentDocumentId,
      )
      if (!assistantMessageId)
        throw new UnprocessableEntityException("This reply can no longer be retried")
      const updatedSession = await this.findSessionById({ sessionId })
      if (!updatedSession) throw new NotFoundException("Conversation not found")
      return { session: updatedSession, assistantMessageId, attachmentDocumentId }
    }
    const turnAttachmentDocumentId = attachmentDocumentId
      ? await this.attachmentForTurn({ connectScope, sessionId, attachmentDocumentId })
      : undefined

    // Create user message, unless the turn is a platform trigger (handoff):
    // the model sees it, the transcript does not.
    if (persistUserMessage) {
      await this.agentMessageConnectRepository.createAndSave(connectScope, {
        sessionId,
        agentSettingsId,
        role: "user",
        content: userContent,
        status: null,
        startedAt: null,
        completedAt: null,
        toolCalls: null,
        attachmentDocumentId: turnAttachmentDocumentId ?? null,
      })
    }

    // Create empty assistant message with streaming status
    const assistantMessageId = v4()
    await this.agentMessageConnectRepository.createAndSave(connectScope, {
      id: assistantMessageId,
      sessionId,
      agentSettingsId,
      role: "assistant",
      content: "",
      status: "streaming",
      startedAt: new Date(),
      completedAt: null,
      toolCalls: null,
    })

    // Reload session with messages
    const updatedSession = await this.findSessionById({ sessionId })

    if (!updatedSession) {
      throw new NotFoundException(`AgentSession with id ${sessionId} not found`)
    }

    return {
      session: updatedSession,
      assistantMessageId,
      attachmentDocumentId: turnAttachmentDocumentId,
    }
  }

  private async retryFailedReply(
    scope: RequiredConnectScope,
    sessionId: string,
    agentSettingsId: string,
    content: string,
    retryReplyId?: string,
    attachmentDocumentId?: string,
  ) {
    return this.transactionService.run(async () => {
      const { reply, user } = await this.messages.lastExchange(scope, sessionId)
      if (
        reply?.role !== "assistant" ||
        (reply.status !== "error" && reply.status !== "aborted") ||
        (retryReplyId !== undefined && reply.id !== retryReplyId) ||
        user?.role !== "user" ||
        user.content !== content ||
        user.attachmentDocumentId !== (attachmentDocumentId ?? null)
      )
        return undefined
      const id = v4()
      if (!(await this.messages.replaceFailedReply(scope, reply, id, agentSettingsId)))
        throw new UnprocessableEntityException("Reply already retried")
      return id
    })
  }

  /**
   * An attachment row is attached to exactly one message (unique column). Sending an interrupted
   * turn again reuses the attachment the user already uploaded, so when the row is taken by an
   * earlier message of this same conversation the new turn gets a copy of it. Only the
   * conversation a file was uploaded for may attach it, whether or not a message carries it yet.
   */
  private async attachmentForTurn({
    connectScope,
    sessionId,
    attachmentDocumentId,
  }: {
    connectScope: RequiredConnectScope
    sessionId: string
    attachmentDocumentId: string
  }): Promise<string> {
    const attachmentDocument = await this.attachmentDocumentsService.findById({
      connectScope,
      attachmentDocumentId,
    })
    if (!attachmentDocument || attachmentDocument.agentSessionId !== sessionId) {
      throw new UnprocessableEntityException(
        `Attachment document with ID ${attachmentDocumentId} belongs to another conversation`,
      )
    }

    const [attachedTo] = await this.agentMessageConnectRepository.find(connectScope, {
      where: { attachmentDocumentId },
      select: { id: true, sessionId: true },
      take: 1,
    })
    if (!attachedTo) return attachmentDocumentId
    if (attachedTo.sessionId !== sessionId) {
      throw new UnprocessableEntityException(
        `Attachment document with ID ${attachmentDocumentId} belongs to another conversation`,
      )
    }

    const copy = await this.attachmentDocumentsService.copyAttachmentDocument({
      connectScope,
      attachmentDocumentId,
    })
    return copy.id
  }

  /**
   * Finalizes streaming by updating assistant message
   * Sets status to "completed" and adds full content
   */
  async finalizeStreaming({
    assistantMessageId,
    fullContent,
    sessionId,
  }: {
    assistantMessageId: string
    fullContent: string
    sessionId: string
  }): Promise<ConversationAgentSession> {
    await this.updateMessageStatusWithIds({
      id: assistantMessageId,
      sessionId,
      status: "completed",
      content: fullContent,
      throwNotFound: true,
    })

    const session = await this.findSessionById({ sessionId })

    if (!session) {
      throw new NotFoundException(`AgentSession with id ${sessionId} not found`)
    }

    return session
  }

  /**
   * Marks a streaming message as error
   */
  async markStreamingError({
    assistantMessageId,
    errorMessage,
    sessionId,
  }: {
    assistantMessageId: string
    errorMessage: string
    sessionId: string
  }): Promise<ConversationAgentSession> {
    await this.updateMessageStatusWithIds({
      id: assistantMessageId,
      sessionId,
      status: "error",
      content: errorMessage,
      throwNotFound: true,
    })

    const session = await this.findSessionById({ sessionId })

    if (!session) {
      throw new NotFoundException(`ConversationAgentSession with id ${sessionId} not found`)
    }

    return session
  }

  private async updateMessageStatus({
    message,
    status,
    content,
  }: {
    message: AgentMessage
    status: "completed" | "error"
    content: string
  }) {
    message.status = status
    message.content = content
    message.completedAt = new Date()
    await this.agentMessageRepository.save(message)
  }

  private async updateMessageStatusWithIds({
    id,
    sessionId,
    status,
    content,
    throwNotFound,
  }: {
    id: string
    sessionId: string
    status: "completed" | "error"
    content: string
    throwNotFound?: true
  }) {
    const message = await this.agentMessageRepository.findOne({
      where: { id, sessionId },
    })
    if (message) {
      await this.updateMessageStatus({ message, status, content })
    } else if (throwNotFound) {
      throw new NotFoundException(`ChatMessage with id ${id} not found in session ${sessionId}`)
    }
  }
  private async persistToolExecutionAndNotifyClient({
    agentSessionScope,
    notifyClient,
    toolExecution,
    assistantMessageId,
  }: {
    agentSessionScope: AgentSessionScope
    assistantMessageId: string
    notifyClient: NotifyClient
    toolExecution: ToolExecutionLog
  }): Promise<void> {
    const { session, connectScope, agentSettings } = agentSessionScope
    const toolCall = {
      id: v4(),
      name: toolExecution.toolName,
      arguments: toolExecution.arguments,
      ...(toolExecution.result !== undefined ? { result: toolExecution.result } : {}),
      ...(toolExecution.mcpApp ? { mcpApp: toolExecution.mcpApp } : {}),
    }

    // Create a tool message in the database for each tool call, so that the session history is complete and reflects what actually happened during the agent execution (including tool calls)
    await this.agentMessageConnectRepository.createAndSave(connectScope, {
      id: v4(),
      sessionId: session.id,
      agentSettingsId: agentSettings.id,
      role: "tool",
      content: `${toolExecution.toolName} called`,
      status: "completed",
      startedAt: new Date(),
      completedAt: null,
      toolCalls: [toolCall],
    })

    const assistantMessage = await this.agentMessageConnectRepository.getOneById(
      connectScope,
      assistantMessageId,
    )
    if (assistantMessage) {
      await this.agentMessageConnectRepository.updateOneById({
        connectScope,
        id: assistantMessageId,
        fields: {
          toolCalls: [...(assistantMessage.toolCalls ?? []), toolCall],
        },
      })
    }

    // Notify client about the form update so it can re-fetch the session and get the latest form state
    notifyClient(
      this.sseEvent({
        type: "notify_client",
        toolName: toolExecution.notifyToolName ?? toolExecution.toolName,
      }),
    )
  }
}
