import type { AgentParamsDto, ConversationRunSeriesRunDto } from "@bayes-platform/eval-contracts"
import { Trans } from "@lingui/react/macro"
import { Link } from "@tanstack/react-router"
import { type ReactNode, useId } from "react"
import { RunStatusBadge } from "./RunStatusBadge"

/** What the list reads of a run of a series, whatever the type of its agent. */
type SeriesRun = Pick<ConversationRunSeriesRunDto, "id" | "position" | "status">

export type RunSeriesRunsProps<TRun extends SeriesRun> = {
  agentParams: AgentParamsDto
  datasetId: string
  /** The runs of the series, in position order. */
  runs: TRun[]
  /** The figure of a run, as the type of agent words it: none before the run has one. */
  figureOf: (run: TRun) => ReactNode
}

/**
 * The runs of a series, for an agent of any type: each by its place, which opens its page, with
 * where it stands and its figure.
 */
export function RunSeriesRuns<TRun extends SeriesRun>({
  agentParams,
  datasetId,
  runs,
  figureOf,
}: RunSeriesRunsProps<TRun>) {
  const headingId = useId()
  return (
    <section className="flex flex-col gap-2" aria-labelledby={headingId}>
      <h2 id={headingId} className="text-base font-semibold">
        <Trans comment="The heading of the list of the runs of a series">Runs</Trans>
      </h2>
      <ul className="flex flex-col divide-y rounded-lg border">
        {runs.map((run) => {
          const position = run.position
          return (
            <li key={run.id} className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm">
              <Link
                to="/o/$organizationId/p/$projectId/a/$agentId/evaluations/$datasetId/runs/$runId"
                params={{ ...agentParams, datasetId, runId: run.id }}
                className="font-medium underline-offset-4 hover:underline"
              >
                <Trans comment="A run of a series, by its place in it, such as Run 2">
                  Run {position}
                </Trans>
              </Link>
              <RunStatusBadge status={run.status} />
              <span className="ml-auto text-muted-foreground tabular-nums">{figureOf(run)}</span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
