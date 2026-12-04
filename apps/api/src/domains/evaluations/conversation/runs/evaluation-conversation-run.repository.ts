import { Injectable } from "@nestjs/common"
import type { Repository } from "typeorm"
import { ConnectRepository } from "@/common/entities/connect-repository"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { TransactionService } from "@/common/transaction/transaction.service"
import { EvaluationConversationRun } from "./evaluation-conversation-run.entity"

/**
 * The runs' writes that go through a custom repository (ADR 0020). The rest of the runs'
 * persistence is still in `EvaluationConversationRunsService`.
 */
@Injectable()
export class EvaluationConversationRunRepository {
  constructor(private readonly transactionService: TransactionService) {}

  /** Points a run at the saved instructions its judge got. */
  async setJudgeInstruction(
    connectScope: RequiredConnectScope,
    runId: string,
    judgeInstructionId: string,
  ): Promise<void> {
    await this.connectRepo().updateManyBy({
      connectScope,
      where: { id: runId },
      fields: { judgeInstructionId },
    })
  }

  private connectRepo(): ConnectRepository<EvaluationConversationRun> {
    return new ConnectRepository(this.repo(), "evaluationConversationRun")
  }

  private repo(): Repository<EvaluationConversationRun> {
    return this.transactionService.getManager().getRepository(EvaluationConversationRun)
  }
}
