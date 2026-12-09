import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@bayes-platform/app-ui/components/field"
import { Input } from "@bayes-platform/app-ui/components/input"
import { RUN_SERIES_MAX_REPETITIONS } from "@bayes-platform/eval-contracts"
import { Trans } from "@lingui/react/macro"
import { useId } from "react"

export type RepetitionsFieldProps = {
  /** How many times the evaluation runs: `NaN` while the field is empty. */
  value: number
  onChange: (repetitions: number) => void
  onBlur: () => void
  isInvalid: boolean
}

/**
 * The part of the form that starts an evaluation which says how many times it runs: once, or
 * several times, to see how stable the agent is.
 */
export function RepetitionsField({ value, onChange, onBlur, isInvalid }: RepetitionsFieldProps) {
  const id = useId()
  return (
    <Field data-invalid={isInvalid}>
      <FieldLabel htmlFor={id}>
        <Trans comment="How many times an evaluation runs">Repetitions</Trans>
      </FieldLabel>
      <Input
        id={id}
        type="number"
        min={1}
        max={RUN_SERIES_MAX_REPETITIONS}
        className="w-28"
        value={Number.isNaN(value) ? "" : value}
        onChange={(event) => onChange(event.target.valueAsNumber)}
        onBlur={onBlur}
        aria-invalid={isInvalid}
      />
      <FieldDescription>
        <Trans>Runs the same evaluation several times to see how stable the agent is.</Trans>
      </FieldDescription>
      {isInvalid ? (
        <FieldError>
          <Trans>Give a whole number of repetitions, from 1 to {RUN_SERIES_MAX_REPETITIONS}.</Trans>
        </FieldError>
      ) : null}
    </Field>
  )
}
