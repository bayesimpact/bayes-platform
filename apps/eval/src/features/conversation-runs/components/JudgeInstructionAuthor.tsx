import type { JudgeInstructionOutputDto } from "@bayes-platform/eval-contracts"
import { Trans } from "@lingui/react/macro"
import { TimeAgo } from "@/components/shared/TimeAgo"

export type JudgeInstructionAuthorProps = {
  instruction: JudgeInstructionOutputDto
  className?: string
}

/** Who saved instructions for the judge, and when: someone who left the platform is not named. */
export function JudgeInstructionAuthor({ instruction, className }: JudgeInstructionAuthorProps) {
  const authorName = instruction.createdBy?.name
  return (
    <span className={className}>
      {authorName ? (
        <Trans
          context="judge instructions"
          comment="Who saved instructions for the judge, such as: Saved by Sam, 2 days ago"
        >
          Saved by {authorName}, <TimeAgo moment={instruction.createdAt} />
        </Trans>
      ) : (
        <Trans
          context="judge instructions"
          comment="Instructions for the judge saved by someone who left, such as: Saved 2 days ago"
        >
          Saved <TimeAgo moment={instruction.createdAt} />
        </Trans>
      )}
    </span>
  )
}
