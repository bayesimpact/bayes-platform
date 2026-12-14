import { Field, FieldError, FieldLabel } from "@bayes-platform/app-ui/components/field"
import { Input } from "@bayes-platform/app-ui/components/input"
import { Label } from "@bayes-platform/app-ui/components/label"
import { RadioGroup, RadioGroupItem } from "@bayes-platform/app-ui/components/radio-group"
import { Plural, Trans } from "@lingui/react/macro"
import { useId } from "react"
import type { RunScope } from "@/lib/run-scope"

export type RunScopeFieldProps = {
  /** How many records the dataset holds, or the subset of it the evaluation asks. */
  recordCount: number
  /** The name of the subset of the dataset the evaluation asks, none for the whole dataset. */
  subsetName?: string | null
  scope: RunScope
  onScopeChange: (scope: RunScope) => void
  /** How many records a limited evaluation asks: `NaN` while the field is empty. */
  limitedCount: number
  onLimitedCountChange: (count: number) => void
  /** Whether the count is not a number of records the evaluation can ask. */
  isLimitedCountInvalid: boolean
}

/**
 * The part of the form that starts an evaluation which says how many records it asks: the whole
 * dataset, or its first records, to try.
 */
export function RunScopeField({
  recordCount,
  subsetName = null,
  scope,
  onScopeChange,
  limitedCount,
  onLimitedCountChange,
  isLimitedCountInvalid,
}: RunScopeFieldProps) {
  const allRecordsId = useId()
  const firstRecordsId = useId()
  const limitedCountId = useId()
  return (
    <>
      <Field>
        <FieldLabel>
          <Trans comment="How much of a dataset an evaluation asks">Records to ask</Trans>
        </FieldLabel>
        <RadioGroup
          value={scope}
          onValueChange={(value) => onScopeChange(value === "limited" ? "limited" : "all")}
        >
          <div className="flex items-center gap-2">
            <RadioGroupItem id={allRecordsId} value="all" />
            <Label htmlFor={allRecordsId} className="font-normal">
              {subsetName === null ? (
                <Plural
                  value={recordCount}
                  one="The # record of the dataset"
                  other="All # records of the dataset"
                />
              ) : (
                <Plural
                  value={recordCount}
                  _0={`No record in ${subsetName}`}
                  one={`The # record of ${subsetName}`}
                  other={`All # records of ${subsetName}`}
                />
              )}
            </Label>
          </div>
          <div className="flex items-center gap-2">
            <RadioGroupItem id={firstRecordsId} value="limited" />
            <Label htmlFor={firstRecordsId} className="font-normal">
              <Trans>Only the first ones, to try</Trans>
            </Label>
          </div>
        </RadioGroup>
      </Field>
      {scope === "limited" ? (
        <Field data-invalid={isLimitedCountInvalid}>
          <FieldLabel htmlFor={limitedCountId}>
            <Trans>How many records</Trans>
          </FieldLabel>
          <Input
            id={limitedCountId}
            type="number"
            min={1}
            max={recordCount}
            className="w-28"
            value={Number.isNaN(limitedCount) ? "" : limitedCount}
            // No more than the dataset holds: a higher number would ask them all anyway.
            onChange={(event) =>
              onLimitedCountChange(Math.min(event.target.valueAsNumber, Math.max(1, recordCount)))
            }
            aria-invalid={isLimitedCountInvalid}
          />
          {isLimitedCountInvalid ? (
            <FieldError>
              <Trans>Give a number of records, 1 or more.</Trans>
            </FieldError>
          ) : null}
        </Field>
      ) : null}
    </>
  )
}
