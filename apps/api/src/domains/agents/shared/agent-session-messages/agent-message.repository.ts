import { Injectable } from "@nestjs/common"
import { LessThanOrEqual, type Repository } from "typeorm"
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

  private connectRepo(): ConnectRepository<AgentMessage> {
    return new ConnectRepository(this.repo(), "agentMessage")
  }

  private repo(): Repository<AgentMessage> {
    return this.transactionService.getManager().getRepository(AgentMessage)
  }
}
