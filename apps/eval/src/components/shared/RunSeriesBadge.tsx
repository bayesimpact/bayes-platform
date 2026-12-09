import type { AgentParamsDto } from "@bayes-platform/eval-contracts"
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
  return (
    <Link
      to="/o/$organizationId/p/$projectId/a/$agentId/evaluations/$datasetId/series/$seriesId"
      params={{ ...agentParams, datasetId, seriesId }}
      className="font-mono text-xs font-medium tabular-nums underline-offset-4 hover:underline"
    >
      {repetitions === null ? position : `${position}/${repetitions}`}
    </Link>
  )
}
