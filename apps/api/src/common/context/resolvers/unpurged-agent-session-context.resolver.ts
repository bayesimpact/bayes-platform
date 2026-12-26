import { GoneException, Injectable } from "@nestjs/common"
import type { ConversationAgentSession } from "@/domains/agents/conversation-agent-sessions/conversation-agent-session.entity"
import type { ContextResolver, ResolvableRequest } from "../context-resolver.interface"
import type { EndpointRequestWithAgentSession } from "../request.interface"

/**
 * Refuses a conversation the retention purge emptied. The purge visits a session once, so anything
 * written to it afterwards would never be erased. Every route that adds content to a conversation
 * asks for this context: a new message, and the file sent with it.
 *
 * Runs after the `agentSession` context and answers 410 `SESSION_EXPIRED`, as the public chat does.
 * As part of the guards, it gives a stream route a real HTTP status: a check made in the handler
 * comes back as an SSE error frame.
 */
@Injectable()
export class UnpurgedAgentSessionContextResolver implements ContextResolver {
  readonly resource = "unpurgedAgentSession" as const

  async resolve(request: ResolvableRequest): Promise<void> {
    const { agentSession } = request as EndpointRequestWithAgentSession<ConversationAgentSession>
    if (!agentSession.purgedAt) return

    throw new GoneException({
      statusCode: 410,
      message: "Session expired",
      error: "Gone",
      code: "SESSION_EXPIRED",
    })
  }
}
