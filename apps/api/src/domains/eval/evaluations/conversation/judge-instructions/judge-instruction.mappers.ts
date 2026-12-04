import type { JudgeInstructionOutputDto } from "@bayes-platform/eval-contracts"
import type { EvaluationJudgeInstructionsService } from "@/domains/evaluations/conversation/judge-instructions/evaluation-judge-instructions.service"

type JudgeInstruction = Awaited<ReturnType<EvaluationJudgeInstructionsService["getInstruction"]>>

/**
 * Saved instructions for the judge, with who saved them: by their name, else their email, and
 * none once they are gone.
 */
export function toJudgeInstructionDto(instruction: JudgeInstruction): JudgeInstructionOutputDto {
  const author = instruction.createdByUser
  return {
    id: instruction.id,
    content: instruction.content,
    createdBy: author ? { id: author.id, name: author.name ?? author.email } : null,
    createdAt: instruction.createdAt.getTime(),
  }
}
