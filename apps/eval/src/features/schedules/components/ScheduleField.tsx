import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@bayes-platform/app-ui/components/field"
import { Input } from "@bayes-platform/app-ui/components/input"
import { NativeSelect, NativeSelectOption } from "@bayes-platform/app-ui/components/native-select"
import { Trans, useLingui } from "@lingui/react/macro"
import { useId } from "react"
import type { WeeklyTime } from "../use-run-schedule"
import { weekdayName } from "../weekday"

type ScheduleFieldProps = {
  isInvalid: boolean
  isProduction: boolean
  value: WeeklyTime | null
  onChange: (value: WeeklyTime | null) => void
}

export function ScheduleField({ isInvalid, isProduction, value, onChange }: ScheduleFieldProps) {
  const { i18n } = useLingui()
  const id = useId()
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  return (
    <div className="flex flex-col gap-3">
      <Field>
        <FieldLabel htmlFor={id}>
          <Trans>When to run</Trans>
        </FieldLabel>
        <NativeSelect
          id={id}
          value={value ? "weekly" : "now"}
          onChange={(event) =>
            onChange(
              event.target.value === "weekly"
                ? { weekday: 2, time: "20:00", timeZone: zone }
                : null,
            )
          }
        >
          <NativeSelectOption value="now">
            <Trans>Now</Trans>
          </NativeSelectOption>
          <NativeSelectOption value="weekly" disabled={!isProduction}>
            <Trans>Weekly</Trans>
          </NativeSelectOption>
        </NativeSelect>
        {!isProduction ? (
          <FieldDescription>
            <Trans>Select the production version to schedule an evaluation.</Trans>
          </FieldDescription>
        ) : null}
      </Field>
      {value ? (
        <>
          <div className="flex gap-3">
            <Field>
              <FieldLabel htmlFor={`${id}-day`}>
                <Trans>Day</Trans>
              </FieldLabel>
              <NativeSelect
                id={`${id}-day`}
                value={value.weekday}
                onChange={(event) => onChange({ ...value, weekday: Number(event.target.value) })}
              >
                {[1, 2, 3, 4, 5, 6, 0].map((day) => (
                  <NativeSelectOption key={day} value={day}>
                    {weekdayName(i18n, day)}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <Field>
              <FieldLabel htmlFor={`${id}-time`}>
                <Trans>Time ({zone})</Trans>
              </FieldLabel>
              <Input
                aria-invalid={isInvalid}
                type="time"
                required
                id={`${id}-time`}
                value={value.time}
                onChange={(event) => onChange({ ...value, time: event.target.value })}
              />
              {isInvalid ? (
                <FieldError>
                  <Trans>Choose a time.</Trans>
                </FieldError>
              ) : null}
            </Field>
          </div>
          <FieldDescription>
            <Trans>
              After the first scheduled evaluation, runs only when the production version changes.
            </Trans>
          </FieldDescription>
        </>
      ) : null}
    </div>
  )
}
