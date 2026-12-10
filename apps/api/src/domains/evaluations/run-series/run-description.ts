import { EVALUATION_CONVERSATION_RUN_DESCRIPTION_MAX_LENGTH } from "@bayes-platform/api-contracts"
import { UnprocessableEntityException } from "@nestjs/common"

/**
 * What a person says about a run or a series, as it is stored: trimmed, and none when blank. Too
 * long is refused.
 */
export function toRunDescription(description: string | null): string | null {
  const trimmed = description?.trim() || null
  if (trimmed !== null && trimmed.length > EVALUATION_CONVERSATION_RUN_DESCRIPTION_MAX_LENGTH) {
    throw new UnprocessableEntityException(
      `description must be at most ${EVALUATION_CONVERSATION_RUN_DESCRIPTION_MAX_LENGTH} characters`,
    )
  }
  return trimmed
}
