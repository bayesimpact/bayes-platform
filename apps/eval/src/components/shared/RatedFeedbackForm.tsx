import { Button } from "@bayes-platform/app-ui/components/button"
import { Field, FieldError, FieldLabel } from "@bayes-platform/app-ui/components/field"
import { Textarea } from "@bayes-platform/app-ui/components/textarea"
import type {
  RatedFeedbackInputDto,
  ReviewCampaignQuestionDto,
} from "@bayes-platform/eval-contracts"
import { zodResolver } from "@hookform/resolvers/zod"
import { Trans } from "@lingui/react/macro"
import { type ReactNode, useId } from "react"
import { Controller, useForm } from "react-hook-form"
import {
  type RatedFeedback,
  type RatedFeedbackDraft,
  ratedFeedbackFormSchema,
  ratedFeedbackInputOf,
  ratedFeedbackValuesOf,
} from "@/lib/rated-feedback"
import { QuestionField } from "./QuestionField"
import { StarRatingInput } from "./StarRatingInput"

export type RatedFeedbackFormProps = {
  questions: ReviewCampaignQuestionDto[]
  /** What the person gave before, to change it, or `null` for a first answer. */
  feedback: RatedFeedback | null
  /**
   * What the person wrote and has not sent, kept by the owner of a form it may hide: the form
   * starts from it, over `feedback`, and keeps each change in it.
   */
  draft?: RatedFeedbackDraft
  /** The label of the rating, such as "Overall rating". */
  ratingLabel: ReactNode
  commentPlaceholder: string
  submitLabel: ReactNode
  /** A second button beside the submit, such as a way back. */
  secondaryAction?: ReactNode
  /** While the answer is sent, the button waits. */
  isPending: boolean
  /** A closed campaign shows the form as it was answered, and takes no change. */
  disabled?: boolean
  onSubmit: (input: RatedFeedbackInputDto) => void
}

/**
 * The form a tester or a reviewer fills: a rating out of five, a comment, and the campaign's
 * questions. It asks for the rating and for every required question before it sends.
 */
export function RatedFeedbackForm({
  questions,
  feedback,
  draft,
  ratingLabel,
  commentPlaceholder,
  submitLabel,
  secondaryAction,
  isPending,
  disabled = false,
  onSubmit,
}: RatedFeedbackFormProps) {
  const ratingLabelId = useId()
  const commentId = useId()
  const form = useForm({
    resolver: zodResolver(ratedFeedbackFormSchema(questions)),
    defaultValues: draft?.values ?? ratedFeedbackValuesOf(questions, feedback),
  })
  // A copy: the form changes its own values in place.
  const keepDraft = () => draft?.save(structuredClone(form.getValues()))

  const handleSubmit = form.handleSubmit((values) => {
    const input = ratedFeedbackInputOf(questions, values)
    if (input) onSubmit(input)
  })

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-5" noValidate>
      <Controller
        control={form.control}
        name="overallRating"
        render={({ field, fieldState }) => (
          <Field data-invalid={fieldState.invalid}>
            <FieldLabel id={ratingLabelId}>
              {ratingLabel}
              <span aria-hidden className="text-destructive">
                *
              </span>
            </FieldLabel>
            <StarRatingInput
              aria-labelledby={ratingLabelId}
              value={field.value}
              onChange={(rating) => {
                field.onChange(rating)
                keepDraft()
              }}
              isInvalid={fieldState.invalid}
              disabled={disabled}
            />
            {fieldState.invalid ? (
              <FieldError>
                <Trans>Give a rating from 1 to 5 stars.</Trans>
              </FieldError>
            ) : null}
          </Field>
        )}
      />
      <Controller
        control={form.control}
        name="comment"
        render={({ field }) => (
          <Field>
            <FieldLabel htmlFor={commentId}>
              <Trans>Comment</Trans>
            </FieldLabel>
            <Textarea
              {...field}
              onChange={(event) => {
                field.onChange(event)
                keepDraft()
              }}
              id={commentId}
              rows={3}
              placeholder={commentPlaceholder}
              disabled={disabled}
            />
          </Field>
        )}
      />
      {questions.map((question) => (
        <Controller
          key={question.id}
          control={form.control}
          name={`answers.${question.id}`}
          render={({ field, fieldState }) => (
            <QuestionField
              question={question}
              value={field.value ?? null}
              onChange={(answer) => {
                field.onChange(answer)
                keepDraft()
              }}
              isInvalid={fieldState.invalid}
              disabled={disabled}
            />
          )}
        />
      ))}
      {disabled ? null : (
        <div className="flex flex-wrap justify-end gap-2">
          {secondaryAction}
          <Button type="submit" disabled={isPending}>
            {submitLabel}
          </Button>
        </div>
      )}
    </form>
  )
}
