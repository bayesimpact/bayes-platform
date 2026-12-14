import type { AnalyticsDailyPointOutputDto } from "@bayes-platform/studio-contracts"
import { useLingui } from "@lingui/react/macro"
import { useId } from "react"
import { DailyBarChart } from "./DailyBarChart"

export type MetricChartCardProps = {
  title: string
  description: string
  /** What the headline figure is, such as "Total conversations". */
  metricLabel: string
  /** The headline figure of the period: a sum for a count, a mean for a daily average. */
  summary: number
  /** One point per day of the period, in order. */
  points: AnalyticsDailyPointOutputDto[]
  /** Whether the metric counts whole things. */
  isWhole: boolean
}

/** A metric of the agent over the period: what it is, its headline figure, and its days. */
export function MetricChartCard({
  title,
  description,
  metricLabel,
  summary,
  points,
  isWhole,
}: MetricChartCardProps) {
  const { i18n } = useLingui()
  const id = useId()
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col rounded-xl border bg-card">
      <header className="flex flex-col border-b sm:flex-row">
        <div className="flex flex-1 flex-col justify-center gap-1 px-6 py-4">
          <h2 id={id} className="font-semibold">
            {title}
          </h2>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        <div className="flex flex-col justify-center gap-1 border-t bg-muted/20 px-6 py-4 sm:border-t-0 sm:border-l sm:px-8">
          <span className="text-xs text-muted-foreground">{metricLabel}</span>
          <span className="text-lg leading-none font-bold tabular-nums sm:text-3xl">
            {i18n.number(summary, { maximumFractionDigits: 2 })}
          </span>
        </div>
      </header>
      <div className="p-2 sm:p-6">
        <DailyBarChart title={title} points={points} metricLabel={metricLabel} isWhole={isWhole} />
      </div>
    </section>
  )
}
