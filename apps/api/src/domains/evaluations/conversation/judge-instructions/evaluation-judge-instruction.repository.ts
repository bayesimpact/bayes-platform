import { Injectable } from "@nestjs/common"
import type { Repository } from "typeorm"
import { ConnectRepository } from "@/common/entities/connect-repository"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { TransactionService } from "@/common/transaction/transaction.service"
import { EvaluationJudgeInstruction } from "./evaluation-judge-instruction.entity"

/** The relation that names who saved instructions. */
const AUTHOR_RELATION = "createdByUser"

@Injectable()
export class EvaluationJudgeInstructionRepository {
  constructor(private readonly transactionService: TransactionService) {}

  /** The project's saved instructions, newest first, each with who saved them. */
  listWithAuthors(connectScope: RequiredConnectScope): Promise<EvaluationJudgeInstruction[]> {
    return this.connectRepo().find(connectScope, {
      relations: [AUTHOR_RELATION],
      order: { createdAt: "DESC" },
    })
  }

  /** Saved instructions of the project, with who saved them: none when the id is of no row of it. */
  findOneWithAuthor(
    connectScope: RequiredConnectScope,
    id: string,
  ): Promise<EvaluationJudgeInstruction | null> {
    return this.connectRepo().getOneById(connectScope, id, { relations: [AUTHOR_RELATION] })
  }

  createInstruction(
    connectScope: RequiredConnectScope,
    fields: Pick<EvaluationJudgeInstruction, "content" | "createdByUserId">,
  ): Promise<EvaluationJudgeInstruction> {
    return this.connectRepo().createAndSave(connectScope, fields)
  }

  private connectRepo(): ConnectRepository<EvaluationJudgeInstruction> {
    return new ConnectRepository(this.repo(), "evaluationJudgeInstruction")
  }

  private repo(): Repository<EvaluationJudgeInstruction> {
    return this.transactionService.getManager().getRepository(EvaluationJudgeInstruction)
  }
}
