import { Injectable } from "@nestjs/common"
import { In, IsNull, LessThanOrEqual, MoreThanOrEqual, type Repository } from "typeorm"
import { ConnectRepository } from "@/common/entities/connect-repository"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { TransactionService } from "@/common/transaction/transaction.service"
import { AgentMessage } from "./agent-message.entity"

@Injectable()
export class AgentMessageRepository {
  constructor(private readonly transactionService: TransactionService) {}

  /**
   * A message of the caller's project, with its session, whoever wrote it, and the agent settings
   * of the revision that wrote the message. Null when the project has no message with that id.
   */
  findWithSession(
    connectScope: RequiredConnectScope,
    agentMessageId: string,
  ): Promise<AgentMessage | null> {
    return this.connectRepo().getOneById(connectScope, agentMessageId, {
      relations: ["agentSettings", "conversationAgentSession"],
    })
  }

  /** The messages of the session of a message written before it, oldest first. */
  async findEarlierMessages(
    connectScope: RequiredConnectScope,
    message: AgentMessage,
  ): Promise<AgentMessage[]> {
    const sessionMessages = await this.connectRepo().find(connectScope, {
      where: { sessionId: message.sessionId, createdAt: LessThanOrEqual(message.createdAt) },
      order: { createdAt: "ASC" },
    })
    return sessionMessages.filter((sessionMessage) => sessionMessage.id !== message.id)
  }

  async lastExchange(scope: RequiredConnectScope, sessionId: string) {
    const [reply, previous] = await this.connectRepo().find(scope, {
      where: [
        { sessionId, role: "user" },
        { sessionId, role: "assistant" },
      ],
      order: { createdAt: "DESC" },
      take: 2,
    })
    // A handoff can put several assistant messages after the same question.
    if (previous?.role !== "assistant") return { reply, user: previous }
    const [user] = await this.connectRepo().find(scope, {
      where: { sessionId, role: "user" },
      order: { createdAt: "DESC" },
      take: 1,
    })
    return { reply, user }
  }

  /** Keep the failed attempt for diagnosis. Only one retry can claim it. */
  async replaceFailedReply(
    scope: RequiredConnectScope,
    reply: AgentMessage,
    id: string,
    agentSettingsId: string,
  ) {
    const { organizationId, projectId } = scope
    const session = { organizationId, projectId, sessionId: reply.sessionId }
    const result = await this.repo().softDelete({
      ...session,
      id: reply.id,
      status: In(["error", "aborted"]),
      deletedAt: IsNull(),
    })
    if (!result.affected) return false
    await this.repo().softDelete({
      ...session,
      role: "tool",
      createdAt: MoreThanOrEqual(reply.createdAt),
      deletedAt: IsNull(),
    })
    await this.connectRepo().createAndSave(scope, {
      sessionId: reply.sessionId,
      id,
      agentSettingsId,
      role: "assistant",
      content: "",
      status: "streaming",
      startedAt: new Date(),
    })
    return true
  }

  private connectRepo(): ConnectRepository<AgentMessage> {
    return new ConnectRepository(this.repo(), "agentMessage")
  }

  private repo(): Repository<AgentMessage> {
    return this.transactionService.getManager().getRepository(AgentMessage)
  }
}
