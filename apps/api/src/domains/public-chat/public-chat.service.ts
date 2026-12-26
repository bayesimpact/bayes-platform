import type { StreamEvent, StreamEventPayload } from "@bayes-platform/api-contracts"
import { Injectable, InternalServerErrorException, Logger, NotFoundException } from "@nestjs/common"
import { InjectRepository } from "@nestjs/typeorm"
import type { Repository } from "typeorm"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
import { Agent } from "@/domains/agents/agent.entity"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { AgentSettingsService } from "@/domains/agents/settings/agent-settings.service"
import type { AgentMessage } from "@/domains/agents/shared/agent-session-messages/agent-message.entity"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { McpAppHtmlService } from "@/domains/agents/shared/agent-session-messages/mcp-app-html.service"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import {
  ActiveAgentScopeService,
  TURN_AGENT_RELATIONS,
} from "@/domains/agents/shared/agent-session-messages/streaming/active-agent-scope.service"
import { runHandoffTurns } from "@/domains/agents/shared/agent-session-messages/streaming/handoff-turn-loop"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { StreamingLlmService } from "@/domains/agents/shared/agent-session-messages/streaming/streaming-llm.service"
import type { McpAppResource } from "@/external/mcp/mcp-app-resource"
import type { AgentEmbedConfig } from "./agent-embed-configs/agent-embed-config.entity"
import type { PublicAgentSession } from "./public-agent-sessions/public-agent-session.entity"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { PublicAgentSessionRepository } from "./public-agent-sessions/public-agent-session.repository"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { PublicAgentSessionsService } from "./public-agent-sessions/public-agent-sessions.service"

/**
 * Domain operations behind the public chat API. Returns entities and raw values; the
 * per-version controllers (`v1/`, `legacy/`) shape them into their contract's DTOs.
 */
@Injectable()
export class PublicChatService {
  private readonly logger = new Logger(PublicChatService.name)

  constructor(
    @InjectRepository(Agent)
    private readonly agentRepository: Repository<Agent>,
    private readonly agentSettingsService: AgentSettingsService,
    private readonly publicAgentSessionsService: PublicAgentSessionsService,
    private readonly publicAgentSessionRepository: PublicAgentSessionRepository,
    private readonly streamingLLMService: StreamingLlmService,
    private readonly mcpAppHtmlService: McpAppHtmlService,
    private readonly activeAgentScopeService: ActiveAgentScopeService,
  ) {}

  async createSession(
    embedConfig: AgentEmbedConfig,
    externalVisitorId?: string,
    callerVariables?: Record<string, string>,
    locale?: string,
  ): Promise<{ session: PublicAgentSession; sessionToken: string }> {
    return this.publicAgentSessionsService.createSession(
      embedConfig,
      externalVisitorId,
      callerVariables,
      locale,
    )
  }

  /**
   * The session and its transcript, without MCP App HTML: reading that connects to every
   * MCP server the transcript points at, which used to hold the whole widget behind its
   * loading shell. It is served separately by `getMcpAppHtml`.
   */
  async getSession(
    publicSession: PublicAgentSession,
  ): Promise<{ session: PublicAgentSession; messages: AgentMessage[] }> {
    return this.publicAgentSessionsService.getSessionWithMessages(publicSession.id)
  }

  /** Current HTML of every MCP App card the session's replies point at, by cache key. */
  async getMcpAppHtml(publicSession: PublicAgentSession): Promise<Map<string, McpAppResource>> {
    const { session, messages } = await this.publicAgentSessionsService.getSessionWithMessages(
      publicSession.id,
    )
    return this.mcpAppHtmlService.readLiveHtml({
      agentId: session.agentId,
      connectScope: { organizationId: session.organizationId, projectId: session.projectId },
      sessionId: session.id,
      messages,
      externalVisitorId: session.externalVisitorId,
    })
  }

  async *streamResponse(
    publicSession: PublicAgentSession,
    userContent: string,
    notifyClient: (event: Extract<StreamEvent, { type: "notify_client" }>) => void,
    options: { inlineCitations?: boolean } = {},
  ): AsyncGenerator<StreamEvent, void, unknown> {
    const agent = await this.agentRepository.findOne({
      where: { id: publicSession.agentId },
      relations: TURN_AGENT_RELATIONS,
    })
    if (!agent) throw new NotFoundException("Agent not found")

    const connectScope = {
      organizationId: publicSession.organizationId,
      projectId: publicSession.projectId,
    }
    // Visitors must be answered by the published settings, never by the draft an
    // author is editing in the agent editor (#636).
    const agentSettings = await this.agentSettingsService.getProduction({
      connectScope,
      agentId: publicSession.agentId,
    })

    const { countersOnly } = await this.publicAgentSessionsService.startTurn(publicSession.id)
    // The caller logs a failed turn from this same object: it must know the rule of the turn.
    publicSession.countersOnly = countersOnly

    // The agent in control answers, and a hand-over runs the next agent's turn
    // in the same response (see handoff-turn-loop.ts). The public contract is
    // one reply per request (one `start`, one `end`), so the turns of one
    // request are streamed as one reply: later `start` events are dropped, the
    // texts are joined by a blank line, and a single `end` carries the whole
    // text. Each turn is still stored as its own message, attributed to the
    // agent that wrote it, which is what the session read returns.
    const turns = runHandoffTurns({
      userContent,
      resolveActiveAgent: async () =>
        this.activeAgentScopeService.resolve({
          connectScope,
          rootAgent: agent,
          rootAgentSettings: agentSettings,
          activeAgentId: await this.publicAgentSessionsService.getActiveAgentId(publicSession.id),
        }),
      runTurn: ({ active, userContent: turnContent, persistUserMessage }) =>
        this.streamingLLMService.streamPublicAgentResponse({
          connectScope,
          publicSessionId: publicSession.id,
          agent: active.agent,
          agentSettings: active.agentSettings,
          handoff: active.handoff,
          userContent: turnContent,
          persistUserMessage,
          inlineCitations: options.inlineCitations,
          notifyClient,
          // Public sessions persist their title, categories and active agent
          // on public_agent_session; their forms live in conversation_form
          // like every session's.
          sessionState: {
            metadataRecalculator: this.publicAgentSessionsService,
            activeAgent: this.publicAgentSessionsService,
          },
          externalVisitorId: publicSession.externalVisitorId,
          promptVariables: publicSession.variables,
          // Defaults of the active agent's settings, re-read for the turn: they
          // force a value into a variable the agent declared after the session
          // was created.
          promptVariableDefaults: active.agentSettings.variables ?? null,
          countersOnly,
        }),
    })
    yield* coalesceTurnsIntoOneReply(turns)
  }

  /** The whole reply in a conversation of this App installation and agent. */
  async replyToAppConversation({
    connectScope,
    appInstallationId,
    agentId,
    conversationId,
    content,
  }: {
    connectScope: RequiredConnectScope
    appInstallationId: string
    agentId: string
    conversationId: string
    content: string
  }): Promise<{ messageId: string; content: string }> {
    const session = await this.publicAgentSessionRepository.findAppSession({
      connectScope,
      appInstallationId,
      agentId,
      sessionId: conversationId,
    })
    if (!session) throw new NotFoundException(`Conversation ${conversationId} not found`)
    return this.replyTo(session, content)
  }

  /**
   * The whole reply to one message, for a channel that shows complete messages (an
   * installed App). Runs the same turns as the stream and keeps the final `end`.
   */
  private async replyTo(
    publicSession: PublicAgentSession,
    userContent: string,
  ): Promise<{ messageId: string; content: string }> {
    let reply: { messageId: string; content: string } | undefined
    for await (const event of this.streamResponse(publicSession, userContent, () => {})) {
      const payload = JSON.parse(String(event.data)) as StreamEventPayload
      if (payload.type === "error") {
        // The error can be the provider's own words, which can quote the conversation.
        const reason = publicSession.countersOnly ? "error not logged" : payload.error
        this.logger.error(`Reply to session ${publicSession.id} failed: ${reason}`)
        throw new InternalServerErrorException("The agent could not answer")
      }
      if (payload.type === "end") {
        reply = { messageId: payload.messageId, content: payload.fullContent }
      }
    }
    if (!reply) throw new InternalServerErrorException("The agent could not answer")
    return reply
  }
}

/**
 * Folds the events of several turns into the frame of one reply: the first
 * `start`, every `chunk` and `notify_client`, one `end` whose `fullContent` is
 * the texts of the turns joined by a blank line. An `error` ends the reply
 * where it happens, as before.
 */
export async function* coalesceTurnsIntoOneReply(
  turns: AsyncGenerator<StreamEvent, void, unknown>,
): AsyncGenerator<StreamEvent, void, unknown> {
  let messageId: string | undefined
  const texts: string[] = []
  for await (const event of turns) {
    const payload = JSON.parse(String(event.data)) as StreamEventPayload
    switch (payload.type) {
      case "start":
        if (messageId === undefined) {
          messageId = payload.messageId
          yield event
        } else {
          yield toStreamEvent({ type: "chunk", content: "\n\n", messageId })
        }
        break
      case "chunk":
        yield toStreamEvent({
          type: "chunk",
          content: payload.content,
          messageId: messageId ?? payload.messageId,
        })
        break
      case "end":
        texts.push(payload.fullContent)
        break
      case "error":
        yield toStreamEvent({ ...payload, messageId: messageId ?? payload.messageId })
        return
      default:
        yield event
    }
  }
  if (messageId !== undefined) {
    yield toStreamEvent({ type: "end", messageId, fullContent: texts.join("\n\n") })
  }
}

function toStreamEvent(payload: StreamEventPayload): StreamEvent {
  return { data: JSON.stringify(payload) } as StreamEvent
}
