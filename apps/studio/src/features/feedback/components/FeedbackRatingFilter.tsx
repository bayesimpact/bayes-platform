import { Button } from "@bayes-platform/app-ui/components/button"
import { ButtonGroup } from "@bayes-platform/app-ui/components/button-group"
import { Trans, useLingui } from "@lingui/react/macro"
import type { ReactNode } from "react"
import type { FeedbackRating } from "../feedback-list"

export type FeedbackRatingFilterProps = {
  /** The feedback the person kept: all of it while `undefined`. */
  rating: FeedbackRating | undefined
  /** How many feedbacks say each thing. */
  counts: Record<FeedbackRating, number>
  onRatingChange: (rating: FeedbackRating | undefined) => void
}

/**
 * The choice of the feedback the page lists, with how many there are of each: all of it, the
 * reported problems, or the good answers. A choice with nothing to list is off.
 */
export function FeedbackRatingFilter({
  rating,
  counts,
  onRatingChange,
}: FeedbackRatingFilterProps) {
  const { t } = useLingui()
  const choices: { value: FeedbackRating | undefined; label: ReactNode; count: number }[] = [
    {
      value: undefined,
      label: <Trans comment="Lists every feedback, whatever it says">All</Trans>,
      count: counts.negative + counts.positive,
    },
    { value: "negative", label: <Trans>Reported problems</Trans>, count: counts.negative },
    { value: "positive", label: <Trans>Good answers</Trans>, count: counts.positive },
  ]
  return (
    // On a narrow screen in a long language, the choices scroll rather than push the page wide.
    <ButtonGroup aria-label={t`Feedback to list`} className="max-w-full overflow-x-auto">
      {choices.map((choice) => (
        <Button
          key={choice.value ?? "all"}
          type="button"
          size="sm"
          variant={choice.value === rating ? "secondary" : "outline"}
          aria-pressed={choice.value === rating}
          disabled={choice.count === 0}
          onClick={() => onRatingChange(choice.value)}
        >
          {choice.label}
          <span className="text-muted-foreground tabular-nums">{choice.count}</span>
        </Button>
      ))}
    </ButtonGroup>
  )
}
