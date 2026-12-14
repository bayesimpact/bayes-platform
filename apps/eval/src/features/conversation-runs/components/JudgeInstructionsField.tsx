import { Field, FieldLabel } from "@bayes-platform/app-ui/components/field"
import { Textarea } from "@bayes-platform/app-ui/components/textarea"
import {
  CONVERSATION_RUN_JUDGE_INSTRUCTIONS_MAX_LENGTH,
  type JudgeInstructionOutputDto,
} from "@bayes-platform/eval-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { useId } from "react"
import { JudgeInstructionPicker } from "./JudgeInstructionPicker"
import { JudgeInstructionsNote } from "./JudgeInstructionsNote"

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
  const labelId = useId()
  const textId = useId()
  const selected = instructions.find((instruction) => instruction.id === selectedId) ?? null
  const text = value.trim()
  return (
    <div className="flex flex-col gap-3">
      <Field>
        <FieldLabel id={labelId} htmlFor={pickerId}>
          <Trans>Instructions for the judge (optional)</Trans>
        </FieldLabel>
        <JudgeInstructionPicker
          id={pickerId}
          labelId={labelId}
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
        <JudgeInstructionsNote selected={selected} text={text} onUndo={onChange} />
      </Field>
    </div>
  )
}
