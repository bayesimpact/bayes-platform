import { Button } from "@bayes-platform/app-ui/components/button"
import { FieldDescription } from "@bayes-platform/app-ui/components/field"
import type { JudgeInstructionOutputDto } from "@bayes-platform/eval-contracts"
import { Trans } from "@lingui/react/macro"
import { JudgeInstructionAuthor } from "./JudgeInstructionAuthor"

export type JudgeInstructionsNoteProps = {
  selected: JudgeInstructionOutputDto | null
  /** The text of the field, trimmed as the run sends it. */
  text: string
  onUndo: (content: string) => void
}

/** What becomes of the text when the run starts: new, saved as it is, changed, or none at all. */
export function JudgeInstructionsNote({ selected, text, onUndo }: JudgeInstructionsNoteProps) {
  if (selected === null) {
    return (
      <FieldDescription>
        <Trans>
          What the judge is told, on top of the expected output. Once the run starts, you can save
          these instructions for the next runs.
        </Trans>
      </FieldDescription>
    )
  }
  if (text === "") {
    return (
      <FieldDescription>
        <Trans>The run gives the judge no instructions.</Trans>
      </FieldDescription>
    )
  }
  if (text === selected.content) {
    return (
      <FieldDescription>
        <JudgeInstructionAuthor instruction={selected} />
      </FieldDescription>
    )
  }
  return (
    <FieldDescription className="flex flex-wrap items-center gap-x-2">
      <Trans>You changed saved instructions: the run saves them as new instructions.</Trans>
      <Button
        type="button"
        variant="link"
        size="sm"
        className="h-auto p-0"
        onClick={() => onUndo(selected.content)}
      >
        <Trans comment="Puts back the text of saved instructions the person changed">
          Undo the changes
        </Trans>
      </Button>
    </FieldDescription>
  )
}
