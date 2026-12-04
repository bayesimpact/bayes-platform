import { Injectable, NotFoundException, UnprocessableEntityException } from "@nestjs/common"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { TransactionService } from "@/common/transaction/transaction.service"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { EvaluationConversationRunRepository } from "../runs/evaluation-conversation-run.repository"
import type { EvaluationJudgeInstruction } from "./evaluation-judge-instruction.entity"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { EvaluationJudgeInstructionRepository } from "./evaluation-judge-instruction.repository"

/** What a run gave its judge, as the service reads it. */
type RunJudgeInstructions = {
  id: string
  judgeInstructions: string | null
  judgeInstructionId: string | null
}

/**
 * The instructions for the judge that a project's evaluators save, to give them again to other
 * runs. Saved instructions never change: a run that changes them saves the new text as other
 * instructions, which it points at.
 */
@Injectable()
export class EvaluationJudgeInstructionsService {
  constructor(
    private readonly transactionService: TransactionService,
    private readonly judgeInstructionRepository: EvaluationJudgeInstructionRepository,
    private readonly runRepository: EvaluationConversationRunRepository,
  ) {}

  /** The project's saved instructions, newest first, each with who saved them. */
  listInstructions(connectScope: RequiredConnectScope): Promise<EvaluationJudgeInstruction[]> {
    return this.judgeInstructionRepository.listWithAuthors(connectScope)
  }

  /** Saved instructions of the project: a 404 when the id is of no instructions of it. */
  async getInstruction(
    connectScope: RequiredConnectScope,
    id: string,
  ): Promise<EvaluationJudgeInstruction> {
    const instruction = await this.judgeInstructionRepository.findOneWithAuthor(connectScope, id)
    if (!instruction) throw new NotFoundException("Judge instructions not found")
    return instruction
  }

  /**
   * Saves the instructions a run gave its judge, by the person who asks, and points the run at
   * them. A run with no instructions, or whose instructions are saved already, is refused.
   */
  async saveRunInstructions({
    connectScope,
    run,
    userId,
  }: {
    connectScope: RequiredConnectScope
    run: RunJudgeInstructions
    userId: string
  }): Promise<EvaluationJudgeInstruction> {
    const content = run.judgeInstructions
    if (content === null) {
      throw new UnprocessableEntityException("This run gave its judge no instructions")
    }
    if (run.judgeInstructionId !== null) {
      throw new UnprocessableEntityException("The instructions of this run are saved already")
    }
    const saved = await this.saveAndLink({ connectScope, runId: run.id, content, userId })
    return this.getInstruction(connectScope, saved)
  }

  /**
   * Points a new run at the saved instructions it started from, or, when the person changed their
   * text, at the new text saved as other instructions. Returns the id the run points at, none when
   * the run started from no saved instructions or gives its judge none.
   */
  async linkNewRun({
    connectScope,
    runId,
    startedFrom,
    content,
    userId,
  }: {
    connectScope: RequiredConnectScope
    runId: string
    startedFrom: EvaluationJudgeInstruction | null
    content: string | null
    userId: string
  }): Promise<string | null> {
    if (startedFrom === null || content === null) return null
    if (startedFrom.content === content) {
      await this.runRepository.setJudgeInstruction(connectScope, runId, startedFrom.id)
      return startedFrom.id
    }
    return this.saveAndLink({ connectScope, runId, content, userId })
  }

  /** Saves instructions and points the run at them, together. */
  private saveAndLink({
    connectScope,
    runId,
    content,
    userId,
  }: {
    connectScope: RequiredConnectScope
    runId: string
    content: string
    userId: string
  }): Promise<string> {
    return this.transactionService.run(async () => {
      const instruction = await this.judgeInstructionRepository.createInstruction(connectScope, {
        content,
        createdByUserId: userId,
      })
      await this.runRepository.setJudgeInstruction(connectScope, runId, instruction.id)
      return instruction.id
    })
  }
}
