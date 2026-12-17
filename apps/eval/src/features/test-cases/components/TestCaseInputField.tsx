import { Badge } from "@bayes-platform/app-ui/components/badge"
import { Button } from "@bayes-platform/app-ui/components/button"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@bayes-platform/app-ui/components/field"
import { Textarea } from "@bayes-platform/app-ui/components/textarea"
import { ToggleGroup, ToggleGroupItem } from "@bayes-platform/app-ui/components/toggle-group"
import { testCaseInputModeSchema } from "@bayes-platform/eval-contracts"
import { Plural, Trans, useLingui } from "@lingui/react/macro"
import { LoaderCircleIcon, VenetianMaskIcon } from "lucide-react"
import { useId } from "react"
import { Controller } from "react-hook-form"
import type { TestCaseReview } from "../hooks/use-test-case-review"

export type TestCaseInputFieldProps = {
  review: TestCaseReview
  /** How many turns came before the person's last message. */
  earlierTurnCount: number
  /** Whether the input is being rewritten or the record saved: nothing else can start. */
  isBusy: boolean
}

/**
 * The input of the record: how it is built, from the conversation or from the last message as it
 * was sent, its text, and the button that anonymizes it.
 */
export function TestCaseInputField({ review, earlierTurnCount, isBusy }: TestCaseInputFieldProps) {
  const { t } = useLingui()
  const id = useId()
  const { inputMode, isRedrafting, isAnonymizing } = review
  return (
    <Controller
      control={review.form.control}
      name="input"
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FieldLabel htmlFor={id}>
                <Trans comment="What a run of a dataset sends to the agent">Input</Trans>
              </FieldLabel>
              {review.isAnonymized ? (
                <Badge variant="secondary">
                  <Trans comment="The input of a test case, once its personal data is removed">
                    Anonymized
                  </Trans>
                </Badge>
              ) : null}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isBusy || field.value.trim() === ""}
              onClick={review.handleAnonymize}
            >
              {isAnonymizing ? (
                <LoaderCircleIcon aria-hidden className="animate-spin motion-reduce:animate-none" />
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
            // A toggle group lets every item go: a click on the current mode changes nothing.
            onValueChange={([value]) => {
              const nextMode = testCaseInputModeSchema.safeParse(value)
              if (nextMode.success && nextMode.data !== inputMode) {
                review.handleInputMode(nextMode.data)
              }
            }}
          >
            {/* A first message has no turn before it to draw a context from. */}
            <ToggleGroupItem value="conversation" disabled={earlierTurnCount === 0}>
              {isRedrafting ? (
                <LoaderCircleIcon aria-hidden className="animate-spin motion-reduce:animate-none" />
              ) : null}
              <Trans comment="A way to build the input of a test case: from the whole conversation">
                Conversation context
              </Trans>
            </ToggleGroupItem>
            <ToggleGroupItem value="lastMessage">
              <Trans comment="A way to build the input of a test case: the user's last message as sent">
                Exact last message
              </Trans>
            </ToggleGroupItem>
          </ToggleGroup>
          <Textarea
            {...field}
            id={id}
            rows={4}
            disabled={isRedrafting || isAnonymizing}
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
          {review.hasRedraftFailed ? (
            <FieldError>
              <Trans>The question could not be drafted. Try again, or write it yourself.</Trans>
            </FieldError>
          ) : review.hasAnonymizeFailed ? (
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
  )
}
