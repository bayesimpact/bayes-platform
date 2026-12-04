import { Input } from "@bayes-platform/app-ui/components/input"
import { Label } from "@bayes-platform/app-ui/components/label"
import { Trans, useLingui } from "@lingui/react/macro"
import { useId } from "react"
import { ChoiceMenu } from "@/components/shared/ChoiceMenu"
import type { AnalyticsRange, AnalyticsSearch } from "../schemas"

export type DateRangeFilterProps = {
  /** The period picked: a rolling one, or a custom one. */
  range: AnalyticsRange
  /** The two days the period runs between, both included, as date fields hold them. */
  days: { from: string; to: string }
  /** Today, as a date field holds it: no day after it can be picked. */
  today: string
  onChange: (changes: Partial<AnalyticsSearch>) => void
}

/**
 * The period the analytics cover: the last 7 or 30 days, as the Studio of apps/web offers, or
 * two days the person picks, in the date fields of the browser.
 */
export function DateRangeFilter({ range, days, today, onChange }: DateRangeFilterProps) {
  const { t } = useLingui()
  const id = useId()
  return (
    <div className="flex flex-wrap items-end justify-end gap-3">
      {range === "custom" ? (
        <>
          <div className="flex flex-col gap-1">
            <Label htmlFor={`${id}-from`} className="text-xs text-muted-foreground">
              <Trans comment="The first day of a period">From</Trans>
            </Label>
            <Input
              id={`${id}-from`}
              type="date"
              value={days.from}
              max={days.to}
              className="h-8 w-fit"
              onChange={(event) => {
                // A cleared field keeps the day it held: a period has both its days.
                if (event.target.value) onChange({ from: event.target.value })
              }}
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor={`${id}-to`} className="text-xs text-muted-foreground">
              <Trans comment="The last day of a period">To</Trans>
            </Label>
            <Input
              id={`${id}-to`}
              type="date"
              value={days.to}
              min={days.from}
              max={today}
              className="h-8 w-fit"
              onChange={(event) => {
                if (event.target.value) onChange({ to: event.target.value })
              }}
            />
          </div>
        </>
      ) : null}
      <ChoiceMenu
        label={t`Date range`}
        value={range}
        options={[
          { value: "last-7-days", label: t`Last 7 days` },
          { value: "last-30-days", label: t`Last 30 days` },
          {
            value: "custom",
            label: t({
              message: "Custom",
              context: "period",
              comment: "A period whose two days the person picks",
            }),
          },
        ]}
        onChange={(next) =>
          // A custom period starts from the days on screen, which the person then moves.
          onChange(
            next === "custom" ? { range: next, from: days.from, to: days.to } : { range: next },
          )
        }
      />
    </div>
  )
}
