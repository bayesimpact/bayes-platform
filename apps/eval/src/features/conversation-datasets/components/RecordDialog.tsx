import { Button } from "@bayes-platform/app-ui/components/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@bayes-platform/app-ui/components/dialog"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@bayes-platform/app-ui/components/field"
import { Textarea } from "@bayes-platform/app-ui/components/textarea"
import {
  CONVERSATION_DATASET_RECORD_MAX_LENGTH,
  type ConversationDatasetRecordInputDto,
  type ConversationDatasetSubsetOutputDto,
  conversationDatasetRecordInputSchema,
} from "@bayes-platform/eval-contracts"
import { zodResolver } from "@hookform/resolvers/zod"
import { Trans, useLingui } from "@lingui/react/macro"
import { type ReactNode, useId } from "react"
import { Controller, useForm } from "react-hook-form"
import { SubsetField } from "@/components/shared/SubsetField"

export type RecordDialogProps = {
  title: ReactNode
  submitLabel: ReactNode
  /** What the fields start with: the record's texts and subset, or none for a new one. */
  defaultValues: ConversationDatasetRecordInputDto
  /** The subsets of the dataset, which the record may go to: none hides the choice. */
  subsets: ConversationDatasetSubsetOutputDto[]
  isPending: boolean
  onSubmit: (record: ConversationDatasetRecordInputDto) => void
  onClose: () => void
}

/**
 * Asks a record's input and expected output, and its subset when the dataset has some, to add it
 * or to change it. Its owner mounts it while it shows.
 */
export function RecordDialog({
  title,
  submitLabel,
  defaultValues,
  subsets,
  isPending,
  onSubmit,
  onClose,
}: RecordDialogProps) {
  const { t } = useLingui()
  const inputId = useId()
  const expectedOutputId = useId()
  const form = useForm({
    resolver: zodResolver(conversationDatasetRecordInputSchema),
    defaultValues,
  })
  const handleSubmit = form.handleSubmit((values) => onSubmit(values))
  const maxLength = CONVERSATION_DATASET_RECORD_MAX_LENGTH
  return (
    <Dialog
      open
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose()
      }}
    >
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            <Trans>
              An evaluation sends the input to the agent, then grades its answer against the
              expected output.
            </Trans>
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(event) => void handleSubmit(event)}
          className="flex flex-col gap-4"
          noValidate
        >
          <Controller
            control={form.control}
            name="input"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={inputId}>
                  <Trans comment="What an evaluation sends to the agent">Input</Trans>
                </FieldLabel>
                <Textarea
                  {...field}
                  id={inputId}
                  autoFocus
                  maxLength={maxLength}
                  className="max-h-48"
                  aria-invalid={fieldState.invalid}
                />
                <FieldDescription>
                  <Trans>The message a person would send to the agent.</Trans>
                </FieldDescription>
                {fieldState.invalid ? (
                  <FieldError>
                    <Trans>Write the input.</Trans>
                  </FieldError>
                ) : null}
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="expectedOutput"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={expectedOutputId}>
                  <Trans comment="The answer an evaluation expects from the agent">
                    Expected output
                  </Trans>
                </FieldLabel>
                <Textarea
                  {...field}
                  id={expectedOutputId}
                  maxLength={maxLength}
                  className="max-h-48"
                  aria-invalid={fieldState.invalid}
                />
                <FieldDescription>
                  <Trans>What a good answer says.</Trans>
                </FieldDescription>
                {fieldState.invalid ? (
                  <FieldError>
                    <Trans>Write the expected output.</Trans>
                  </FieldError>
                ) : null}
              </Field>
            )}
          />
          {subsets.length > 0 ? (
            <Controller
              control={form.control}
              name="subsetId"
              render={({ field }) => (
                <SubsetField
                  label={
                    <Trans comment="The subset of a dataset a record belongs to">Subset</Trans>
                  }
                  noneLabel={t({
                    message: "None: the dataset alone",
                    comment: "The choice of no subset for a record of a dataset",
                  })}
                  optionLabelOf={(subset) => subset.name}
                  subsets={subsets}
                  value={field.value ?? null}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                />
              )}
            />
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              <Trans>Cancel</Trans>
            </Button>
            <Button type="submit" disabled={isPending}>
              {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
