import { Button } from "@bayes-platform/app-ui/components/button"
import { Field, FieldDescription, FieldLabel } from "@bayes-platform/app-ui/components/field"
import { Textarea } from "@bayes-platform/app-ui/components/textarea"
import {
  CONVERSATION_RUN_JUDGE_INSTRUCTIONS_MAX_LENGTH,
  type JudgeInstructionOutputDto,
} from "@bayes-platform/eval-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { useId } from "react"
import { JudgeInstructionAuthor } from "./JudgeInstructionAuthor"
import { JudgeInstructionPicker } from "./JudgeInstructionPicker"

export type JudgeInstructionsFieldProps = {
  /** The saved instructions of the project, newest first. */
  instructions: JudgeInstructionOutputDto[]
  /** The id of the saved instructions picked, none for new ones. */
  selectedId: string | null
  /** Picks saved instructions, whose text fills the field, or new ones, which empty it. */
  onSelect: (instruction: JudgeInstructionOutputDto | null) => void
  /** The text the judge gets. */
  value: string
  onChange: (value: string) => void
  onBlur: () => void
  isInvalid: boolean
}

/**
 * The instructions a new run gives its judge: new ones, or saved ones that the field fills and the
 * person may change. Saved instructions changed in the least are saved as new ones when the run
 * is created, so the saved ones never change.
 */
export function JudgeInstructionsField({
  instructions,
  selectedId,
  onSelect,
  value,
  onChange,
  onBlur,
  isInvalid,
}: JudgeInstructionsFieldProps) {
  const { t } = useLingui()
  const pickerId = useId()
  const textId = useId()
  const selected = instructions.find((instruction) => instruction.id === selectedId) ?? null
  const isChanged = selected !== null && value.trim() !== selected.content
  return (
    <div className="flex flex-col gap-3">
      <Field>
        <FieldLabel htmlFor={pickerId}>
          <Trans>Instructions for the judge (optional)</Trans>
        </FieldLabel>
        <JudgeInstructionPicker
          id={pickerId}
          instructions={instructions}
          selected={selected}
          onSelect={onSelect}
        />
      </Field>
      <Field data-invalid={isInvalid}>
        <FieldLabel htmlFor={textId} className="sr-only">
          <Trans>Text of the instructions for the judge</Trans>
        </FieldLabel>
        <Textarea
          id={textId}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
          maxLength={CONVERSATION_RUN_JUDGE_INSTRUCTIONS_MAX_LENGTH}
          placeholder={t`e.g. Penalize answers that are not in the expected language`}
          aria-invalid={isInvalid}
        />
        {selected === null ? (
          <FieldDescription>
            <Trans>
              What the judge is told, on top of the expected output. Once the run is over, you can
              save them for the next runs.
            </Trans>
          </FieldDescription>
        ) : isChanged ? (
          <FieldDescription className="flex flex-wrap items-center gap-x-2">
            <Trans>You changed saved instructions: the run saves them as new instructions.</Trans>
            <Button
              type="button"
              variant="link"
              size="sm"
              className="h-auto p-0"
              onClick={() => onChange(selected.content)}
            >
              <Trans comment="Puts back the text of saved instructions the person changed">
                Undo the changes
              </Trans>
            </Button>
          </FieldDescription>
        ) : (
          <FieldDescription>
            <JudgeInstructionAuthor instruction={selected} />
          </FieldDescription>
        )}
      </Field>
    </div>
  )
}
