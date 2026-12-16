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
import type {
  CampaignSessionParamsDto,
  TestCaseInputDraftOutputDto,
} from "@bayes-platform/eval-contracts"
import { Trans } from "@lingui/react/macro"
import { LoaderCircleIcon, ThumbsDownIcon, ThumbsUpIcon } from "lucide-react"
import { useId } from "react"
import { Controller } from "react-hook-form"
import { useTestCaseReview } from "../hooks/use-test-case-review"
import type { ReviewedTestCase } from "../schemas"
import type { TestCaseJudgement } from "../test-cases"
import { TestCaseInputField } from "./TestCaseInputField"

export type TestCaseReviewStepProps = {
  session: CampaignSessionParamsDto
  agentMessageId: string
  judgement: TestCaseJudgement
  inputDraft: TestCaseInputDraftOutputDto
  expectedOutput: string
  /** Whether the save is on its way, and whether the last one failed. */
  isSaving: boolean
  hasSaveFailed: boolean
  onBack: () => void
  onSave: (reviewed: ReviewedTestCase) => void
}

/** The second step: the input and the expected answer drafted for the record, both editable. */
export function TestCaseReviewStep({
  session,
  agentMessageId,
  judgement,
  inputDraft,
  expectedOutput,
  isSaving,
  hasSaveFailed,
  onBack,
  onSave,
}: TestCaseReviewStepProps) {
  const id = useId()
  const review = useTestCaseReview({ session, agentMessageId, inputDraft, expectedOutput })
  const isBusy = review.isRedrafting || review.isAnonymizing || isSaving
  const isGood = judgement.verdict === "good"
  const datasetName = judgement.dataset.name
  return (
    <form className="flex flex-col gap-5" onSubmit={review.form.handleSubmit(onSave)}>
      <div className="flex flex-col gap-1.5 text-sm">
        <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
          <Badge variant="outline">
            {isGood ? <ThumbsUpIcon aria-hidden /> : <ThumbsDownIcon aria-hidden />}
            {isGood ? <Trans>Good answer</Trans> : <Trans>Bad answer</Trans>}
          </Badge>
          <Trans comment="Between the verdict on an answer and the dataset its test case goes to">
            to
          </Trans>
          <span className="font-medium text-foreground">
            {judgement.dataset.id === null ? (
              <Trans comment="A dataset that saving the test case creates, named before it exists">
                {datasetName} (new)
              </Trans>
            ) : (
              datasetName
            )}
          </span>
        </div>
        {judgement.comment ? (
          <p className="text-muted-foreground italic">{judgement.comment}</p>
        ) : null}
      </div>
      <TestCaseInputField
        review={review}
        earlierTurnCount={inputDraft.earlierTurnCount}
        isBusy={isBusy}
      />
      <Controller
        control={review.form.control}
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
