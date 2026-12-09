import type { RunSeriesFiguresDto } from "@bayes-platform/eval-contracts"
import { Plural, Trans, useLingui } from "@lingui/react/macro"
import type { ReactNode } from "react"
import { StatCard } from "./StatCard"

export type RunSeriesFiguresProps = {
  /** What the stability of a series counts, whatever the type of its agent. */
  stability: {
    completedRuns: number
    totalRuns: number
    figures: RunSeriesFiguresDto
    /** None below 2 completed runs. */
    stableRecords: number | null
    totalRecords: number
  }
  /** A figure as the type of agent words it: a score out of 5, or a share of matches. */
  formatFigure: (value: number) => string
  /** What each figure is taken over, such as the average score of each run. */
  hint: ReactNode
}

/**
 * The figures of a series over its completed runs: their average, their median, the lowest and
 * the highest, then how many records gave the same result in every run, and how many runs are
 * over. Below 2 completed runs, no record can be called stable: it says so.
 */
export function RunSeriesFigures({ stability, formatFigure, hint }: RunSeriesFiguresProps) {
  const { i18n } = useLingui()
  const { figures } = stability
  const figureText = (value: number | null) => (value === null ? "–" : formatFigure(value))
  const completedRuns = stability.completedRuns
  const runs = i18n.number(stability.totalRuns)
  const stable = stability.stableRecords === null ? null : i18n.number(stability.stableRecords)
  const total = i18n.number(stability.totalRecords)
  return (
    <section className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label={<Trans comment="The average of a figure over the runs of a series">Average</Trans>}
          value={figureText(figures.average)}
        />
        <StatCard
          label={<Trans comment="The median of a figure over the runs of a series">Median</Trans>}
          value={figureText(figures.median)}
        />
        <StatCard
          label={
            <Trans comment="The lowest value of a figure over the runs of a series">Lowest</Trans>
          }
          value={figureText(figures.min)}
        />
        <StatCard
          label={
            <Trans comment="The highest value of a figure over the runs of a series">Highest</Trans>
          }
          value={figureText(figures.max)}
        />
      </div>
      <div className="flex flex-col gap-1 text-sm text-muted-foreground">
        <p>{hint}</p>
        <p className="font-medium text-foreground">
          {stable === null ? (
            <Trans>Not enough completed runs to measure stability</Trans>
          ) : (
            <Trans comment="How many records of a series gave the same result in every completed run">
              Stable records: {stable} of {total}
            </Trans>
          )}
        </p>
        <p>
          <Plural
            comment="How many runs of a series are over, out of all its runs"
            value={completedRuns}
            one={`# of ${runs} runs completed`}
            other={`# of ${runs} runs completed`}
          />
        </p>
      </div>
    </section>
  )
}
