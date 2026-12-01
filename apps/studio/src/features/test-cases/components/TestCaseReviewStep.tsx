import { Badge } from "@bayes-platform/app-ui/components/badge"
import { Button } from "@bayes-platform/app-ui/components/button"
import { DialogFooter } from "@bayes-platform/app-ui/components/dialog"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@bayes-platform/app-ui/components/field"
import { Textarea } from "@bayes-platform/app-ui/components/textarea"
import { ToggleGroup, ToggleGroupItem } from "@bayes-platform/app-ui/components/toggle-group"
import {
  type ProjectParamsDto,
  type TestCaseInputDraftOutputDto,
  testCaseInputModeSchema,
} from "@bayes-platform/studio-contracts"
import { zodResolver } from "@hookform/resolvers/zod"
import { Plural, Trans, useLingui } from "@lingui/react/macro"
import { LoaderCircleIcon, ThumbsDownIcon, ThumbsUpIcon, VenetianMaskIcon } from "lucide-react"
import { useId } from "react"
import { Controller, useForm, useWatch } from "react-hook-form"
import { z } from "zod"
import { useAnonymizeTestCaseText, useDraftTestCaseInput } from "../api/mutations"
import type { TestCaseJudgement } from "../test-cases"

/** The input and the expected answer of the record, as the person reviews them. */
const reviewFormSchema = z.object({
  inputMode: testCaseInputModeSchema,
  input: z.string().trim().min(1),
  expectedOutput: z.string().trim().min(1),
  isAnonymized: z.boolean(),
})

export type ReviewedTestCase = z.output<typeof reviewFormSchema>

export type TestCaseReviewStepProps = {
  project: ProjectParamsDto
  agentMessageId: string
  judgement: TestCaseJudgement
  /** The name of the dataset the record goes to, as the step says it. */
  datasetName: string
  /** The last message of the person and the turns before it, which the modes rely on. */
  inputDraft: TestCaseInputDraftOutputDto
  expectedOutput: string
  /** Whether the save is on its way, and whether the last one failed. */
  isSaving: boolean
  hasSaveFailed: boolean
  onBack: () => void
  onSave: (reviewed: ReviewedTestCase) => void
}

/**
 * Second step of saving a test case: the input and the expected answer proposed for the record,
 * both editable. Another mode drafts the input again, and Anonymize asks an LLM to take the
 * personal data out of it, whichever mode is on.
 */
export function TestCaseReviewStep({
  project,
  agentMessageId,
  judgement,
  datasetName,
  inputDraft,
  expectedOutput,
  isSaving,
  hasSaveFailed,
  onBack,
  onSave,
}: TestCaseReviewStepProps) {
  const { t } = useLingui()
  const id = useId()
  const redraft = useDraftTestCaseInput(project, agentMessageId)
  const anonymize = useAnonymizeTestCaseText(project, agentMessageId)
  const form = useForm({
    resolver: zodResolver(reviewFormSchema),
    defaultValues: {
      inputMode: inputDraft.inputMode,
      input: inputDraft.input,
      expectedOutput,
      isAnonymized: false,
    },
  })
  const inputMode = useWatch({ control: form.control, name: "inputMode" })
  const isAnonymized = useWatch({ control: form.control, name: "isAnonymized" })
  // The input is locked while an LLM writes it.
  const isWriting = redraft.isPending || anonymize.isPending
  const isBusy = isWriting || isSaving
  const { lastUserMessage, earlierTurnCount } = inputDraft
  const isGood = judgement.verdict === "good"

  const replaceInput = (input: string, isNowAnonymized: boolean) => {
    form.setValue("input", input, { shouldDirty: true, shouldValidate: true })
    form.setValue("isAnonymized", isNowAnonymized)
  }

  const handleInputMode = (nextMode: ReviewedTestCase["inputMode"]) => {
    form.setValue("inputMode", nextMode)
    anonymize.reset()
    if (nextMode === "lastMessage") {
      redraft.reset()
      replaceInput(lastUserMessage, false)
      return
    }
    redraft.mutate(nextMode, { onSuccess: (drafted) => replaceInput(drafted.input, false) })
  }

  return (
    <form className="flex flex-col gap-5" onSubmit={form.handleSubmit(onSave)}>
      <div className="flex flex-col gap-1.5 text-sm">
        <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
          <Badge variant="outline">
            {isGood ? <ThumbsUpIcon aria-hidden /> : <ThumbsDownIcon aria-hidden />}
            {isGood ? <Trans>Good answer</Trans> : <Trans>Bad answer</Trans>}
          </Badge>
          <Trans comment="Between the verdict on an answer and the dataset its test case goes to">
            to
          </Trans>
          <span className="font-medium text-foreground">{datasetName}</span>
        </div>
        {judgement.comment ? (
          <p className="text-muted-foreground italic">{judgement.comment}</p>
        ) : null}
      </div>
      <Controller
        control={form.control}
        name="input"
        render={({ field, fieldState }) => (
          <Field data-invalid={fieldState.invalid}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FieldLabel htmlFor={`${id}-input`}>
                  <Trans comment="What a run of a dataset sends to the agent">Input</Trans>
                </FieldLabel>
                {isAnonymized ? (
                  <Badge variant="secondary">
                    <Trans>Anonymized</Trans>
                  </Badge>
                ) : null}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isBusy}
                onClick={() =>
                  anonymize.mutate(form.getValues("input"), {
                    onSuccess: (text) => replaceInput(text, true),
                  })
                }
              >
                {anonymize.isPending ? (
                  <LoaderCircleIcon
                    aria-hidden
                    className="animate-spin motion-reduce:animate-none"
                  />
                ) : (
                  <VenetianMaskIcon aria-hidden />
                )}
                <Trans>Anonymize</Trans>
              </Button>
            </div>
            <ToggleGroup
              aria-label={t`How the input is built`}
              variant="outline"
              size="sm"
              spacing={0}
              value={[inputMode]}
              disabled={isBusy}
              // A toggle group lets every item go: the mode stays when the person clicks it again.
              onValueChange={(values) => {
                const nextMode = testCaseInputModeSchema.safeParse(values[0])
                if (nextMode.success && nextMode.data !== inputMode) handleInputMode(nextMode.data)
              }}
            >
              {/* A first message has no turn before it to draw a context from. */}
              <ToggleGroupItem value="conversation" disabled={earlierTurnCount === 0}>
                {redraft.isPending ? (
                  <LoaderCircleIcon
                    aria-hidden
                    className="animate-spin motion-reduce:animate-none"
                  />
                ) : null}
                <Trans>Conversation context</Trans>
              </ToggleGroupItem>
              <ToggleGroupItem value="lastMessage">
                <Trans>Exact last message</Trans>
              </ToggleGroupItem>
            </ToggleGroup>
            <Textarea
              {...field}
              id={`${id}-input`}
              rows={4}
              disabled={isWriting}
              aria-invalid={fieldState.invalid}
            />
            <FieldDescription>
              {earlierTurnCount === 0 ? (
                <Trans>
                  This answer replies to the first message, so that message holds the whole
                  conversation.
                </Trans>
              ) : inputMode === "conversation" ? (
                <Plural
                  value={earlierTurnCount}
                  one="Written by an LLM from the earlier turn, so the question stands on its own when a run replays it."
                  other="Written by an LLM from the # earlier turns, so the question stands on its own when a run replays it."
                />
              ) : (
                <Plural
                  value={earlierTurnCount}
                  one="The user's last message as sent. A run does not replay the earlier turn."
                  other="The user's last message as sent. A run does not replay the # earlier turns."
                />
              )}
            </FieldDescription>
            {redraft.isError ? (
              <FieldError>
                <Trans>The question could not be drafted. Try again, or write it yourself.</Trans>
              </FieldError>
            ) : anonymize.isError ? (
              <FieldError>
                <Trans>The input could not be anonymized. Try again.</Trans>
              </FieldError>
            ) : fieldState.invalid ? (
              <FieldError>
                <Trans>The input cannot be empty.</Trans>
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
            <FieldLabel htmlFor={`${id}-expected`}>
              <Trans>Expected answer</Trans>
            </FieldLabel>
            <Textarea {...field} id={`${id}-expected`} rows={6} aria-invalid={fieldState.invalid} />
            <FieldDescription>
              {isGood ? (
                <Trans>The agent's answer, kept as the reference each run is graded against.</Trans>
              ) : (
                <Trans>
                  Drafted by an LLM from what you said is wrong. Each run is graded against it.
                </Trans>
              )}
            </FieldDescription>
            {fieldState.invalid ? (
              <FieldError>
                <Trans>The expected answer cannot be empty.</Trans>
              </FieldError>
            ) : null}
          </Field>
        )}
      />
      {hasSaveFailed ? (
        <p
          role="alert"
          className="rounded-md border border-destructive/30 p-3 text-sm text-destructive"
        >
          <Trans>The test case could not be saved. Try again.</Trans>
        </p>
      ) : null}
      <DialogFooter>
        <Button type="button" variant="outline" disabled={isBusy} onClick={onBack}>
          <Trans comment="Goes back to the step before, in a dialog">Back</Trans>
        </Button>
        <Button type="submit" disabled={isBusy}>
          {isSaving ? (
            <LoaderCircleIcon aria-hidden className="animate-spin motion-reduce:animate-none" />
          ) : null}
          <Trans>Save test case</Trans>
        </Button>
      </DialogFooter>
    </form>
  )
}
