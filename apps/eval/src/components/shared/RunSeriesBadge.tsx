import type { AgentParamsDto } from "@bayes-platform/eval-contracts"
import { useLingui } from "@lingui/react/macro"
import { Link } from "@tanstack/react-router"

export type RunSeriesBadgeProps = {
  agentParams: AgentParamsDto
  datasetId: string
  seriesId: string
  /** The place of the run in its series, from 1. */
  position: number
  /** How many runs the series holds: none while the series is not in the project's list. */
  repetitions: number | null
}

/** The place of a run in its series, such as 2/5, which opens the series' page. */
export function RunSeriesBadge({
  agentParams,
  datasetId,
  seriesId,
  position,
  repetitions,
}: RunSeriesBadgeProps) {
  const { t, i18n } = useLingui()
  const place = i18n.number(position)
  const count = repetitions === null ? null : i18n.number(repetitions)
  return (
    <Link
      to="/o/$organizationId/p/$projectId/a/$agentId/evaluations/$datasetId/series/$seriesId"
      params={{ ...agentParams, datasetId, seriesId }}
      aria-label={
        count === null
          ? t({
              message: `Run ${place} of its series`,
              comment: "The link from a run to its series, by its place in it",
            })
          : t({
              message: `Run ${place} of ${count} of its series`,
              comment:
                "The link from a run to its series, by its place in it and how many runs it holds",
            })
      }
      className="font-mono text-xs font-medium tabular-nums underline-offset-4 hover:underline"
    >
      {count === null ? place : `${place}/${count}`}
    </Link>
  )
}
