import { randomUUID } from "node:crypto"
import { Factory } from "fishery"
import type { RequiredScopeTransientParams } from "@/common/entities/connect-required-fields"
import type { User } from "@/domains/users/user.entity"
import type { EvaluationJudgeInstruction } from "./evaluation-judge-instruction.entity"

type EvaluationJudgeInstructionTransientParams = RequiredScopeTransientParams & {
  /** Who saved them: none for instructions whose author is gone. */
  createdByUser?: User
}

class EvaluationJudgeInstructionFactory extends Factory<
  EvaluationJudgeInstruction,
  EvaluationJudgeInstructionTransientParams
> {}

export const evaluationJudgeInstructionFactory = EvaluationJudgeInstructionFactory.define(
  ({ params, transientParams }) => {
    if (!transientParams.organization) {
      throw new Error("organization transient is required")
    }
    if (!transientParams.project) {
      throw new Error("project transient is required")
    }
    const now = new Date()
    return {
      id: params.id || randomUUID(),
      organizationId: transientParams.organization.id,
      projectId: transientParams.project.id,
      content:
        params.content ?? "Accept an answer that names the right plan, whatever its wording.",
      createdByUserId: transientParams.createdByUser?.id ?? null,
      createdAt: params.createdAt || now,
      updatedAt: params.updatedAt || now,
      deletedAt: params.deletedAt ?? null,
    } satisfies EvaluationJudgeInstruction
  },
)
