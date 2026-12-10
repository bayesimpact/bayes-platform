import type { AgentParamsDto, ConversationRunOutputDto } from "@bayes-platform/eval-contracts"
import type { MessageDescriptor } from "@lingui/core"
import { msg } from "@lingui/core/macro"
import { Link } from "@tanstack/react-router"
import { type ColumnDef, createColumnHelper } from "@tanstack/react-table"
import { cn } from "cn"
import type { ReactNode } from "react"
import { Count } from "@/components/shared/Count"
import { RunCompareAllCheckbox } from "@/components/shared/RunCompareAllCheckbox"
import { RunCompareCheckbox } from "@/components/shared/RunCompareCheckbox"
import { RunSeriesBadge } from "@/components/shared/RunSeriesBadge"
import { TimeAgo } from "@/components/shared/TimeAgo"
import { shortIdOf } from "@/lib/short-id"
import { scoreOf } from "../score"

const columnHelper = createColumnHelper<ConversationRunOutputDto>()

/** The texts of the headers, which the table translates. */
const runColumnLabels = {
  id: msg({ message: "ID", comment: "The header of the column of the short ids of the runs" }),
  series: msg({
    message: "Series",
    comment: "The header of the column of the place of a run in its series of repeated runs",
  }),
  started: msg({ message: "Started", comment: "The header of the column of when a run started" }),
  records: msg({
    message: "Records",
    context: "run scope",
    comment: "The header of the column of the records a run asked: a subset, or the whole dataset",
  }),
  wholeDataset: msg({
    message: "Whole dataset",
    comment: "A run that asked every record of its dataset, rather than those of one subset",
  }),
  version: msg({ message: "Version", comment: "The version of the agent a run evaluated" }),
  model: msg({ message: "Model", comment: "The model of the agent's version a run evaluated" }),
  judge: msg({ message: "Judge model", comment: "The model that graded a run" }),
  judgeInstructions: msg({
    message: "Instructions for the judge",
    comment: "The header of the column of the instructions a run gave its judge",
  }),
  description: msg({ message: "Description" }),
  score: msg({ message: "Score", comment: "The average score of a run" }),
  graded: msg({ message: "Graded", comment: "How many records of a run are graded" }),
} satisfies Record<string, MessageDescriptor>

/**
 * A long text of a run in its row, two lines at most, whole on hover: the run's page shows it
 * whole. An empty one is a dash.
 */
function clampedTextOf(text: string, { isMuted = false }: { isMuted?: boolean } = {}) {
  if (text === "") return <span className="text-muted-foreground">–</span>
  return (
    <p
      title={text}
      className={cn(
        "line-clamp-2 max-w-64 min-w-40 whitespace-normal wrap-anywhere",
        isMuted && "text-muted-foreground",
      )}
    >
      {text}
    </p>
  )
}

/** The columns of the runs of a dataset that stand at one status: an id opens its run. */
export function conversationRunColumnsOf({
  agent,
  locale,
  translate,
  subsetNameOf,
  seriesRepetitions,
  renderVersion,
  renderActions,
}: {
  agent: AgentParamsDto
  locale: string
  translate: (descriptor: MessageDescriptor) => string
  /**
   * The name of the subset a run asked alone, none for a run of the whole dataset or of a subset
   * the list lacks; `null` hides the column.
   */
  subsetNameOf: ((run: ConversationRunOutputDto) => string | null) | null
  /** How many runs each series of the project holds, by its id. */
  seriesRepetitions: ReadonlyMap<string, number>
  /** The version a run asked, which opens the history of the agent's versions on it. */
  renderVersion: (run: ConversationRunOutputDto) => ReactNode
  /** What a row offers: the way to its run, and what the person can do with it. */
  renderActions: (run: ConversationRunOutputDto) => ReactNode
}): ColumnDef<ConversationRunOutputDto, unknown>[] {
  // Safe: each helper call types its own value, and the list holds them as columns of any value.
  return [
    columnHelper.display({
      id: "select",
      // The components themselves, so a box stays the same one from one render to the next.
      header: RunCompareAllCheckbox,
      cell: RunCompareCheckbox,
    }),
    columnHelper.accessor((run) => shortIdOf(run.id), {
      id: "id",
      header: translate(runColumnLabels.id),
      enableSorting: false,
      cell: (context) => (
        <Link
          to="/o/$organizationId/p/$projectId/a/$agentId/evaluations/$datasetId/runs/$runId"
          params={{
            ...agent,
            datasetId: context.row.original.evaluationConversationDatasetId,
            runId: context.row.original.id,
          }}
          title={context.row.original.id}
          className="font-mono text-xs font-medium underline-offset-4 hover:underline"
        >
          {context.getValue()}
        </Link>
      ),
    }),
    columnHelper.accessor((run) => run.seriesPosition, {
      id: "series",
      header: translate(runColumnLabels.series),
      enableSorting: false,
      cell: (context) => {
        const run = context.row.original
        if (run.seriesId === null || run.seriesPosition === null) return null
        return (
          <RunSeriesBadge
            agentParams={agent}
            datasetId={run.evaluationConversationDatasetId}
            seriesId={run.seriesId}
            position={run.seriesPosition}
            repetitions={seriesRepetitions.get(run.seriesId) ?? null}
          />
        )
      },
    }),
    columnHelper.accessor("createdAt", {
      header: translate(runColumnLabels.started),
      // How long ago, with the full date and time on hover.
      cell: (context) => <TimeAgo moment={context.getValue()} />,
    }),
    ...(subsetNameOf
      ? [
          columnHelper.accessor((run) => subsetNameOf(run) ?? "", {
            id: "records",
            header: translate(runColumnLabels.records),
            enableSorting: false,
            cell: (context) => {
              // A run with no subset asked the whole dataset. One whose subset the cached list
              // lacks, deleted meanwhile, is a dash: it never asked the whole dataset.
              if (context.row.original.evaluationConversationDatasetSubsetId === null) {
                return (
                  <span className="text-muted-foreground">
                    {translate(runColumnLabels.wholeDataset)}
                  </span>
                )
              }
              const name = context.getValue()
              return name === "" ? <span className="text-muted-foreground">–</span> : name
            },
          }),
        ]
      : []),
    columnHelper.accessor((run) => run.agentSettings.revision, {
      id: "version",
      header: translate(runColumnLabels.version),
      cell: (context) => renderVersion(context.row.original),
      meta: { headerClassName: "text-right", cellClassName: "text-right tabular-nums" },
    }),
    columnHelper.accessor((run) => run.agentSettings.model, {
      id: "model",
      header: translate(runColumnLabels.model),
      cell: (context) => <span className="font-mono text-xs">{context.getValue()}</span>,
    }),
    columnHelper.accessor("judgeModel", {
      header: translate(runColumnLabels.judge),
      cell: (context) => <span className="font-mono text-xs">{context.getValue()}</span>,
    }),
    columnHelper.accessor((run) => run.judgeInstructions ?? "", {
      id: "judgeInstructions",
      header: translate(runColumnLabels.judgeInstructions),
      enableSorting: false,
      cell: (context) => clampedTextOf(context.getValue(), { isMuted: true }),
    }),
    columnHelper.accessor((run) => run.description ?? "", {
      id: "description",
      header: translate(runColumnLabels.description),
      enableSorting: false,
      cell: (context) => clampedTextOf(context.getValue()),
    }),
    columnHelper.accessor((run) => run.summary?.averageScore ?? null, {
      id: "score",
      header: translate(runColumnLabels.score),
      cell: (context) => {
        const score = context.getValue()
        return score === null ? "–" : scoreOf(score, locale)
      },
      meta: { headerClassName: "text-right", cellClassName: "text-right tabular-nums" },
    }),
    columnHelper.accessor((run) => run.summary?.graded ?? null, {
      id: "graded",
      header: translate(runColumnLabels.graded),
      cell: (context) => {
        const summary = context.row.original.summary
        if (!summary) return "–"
        return (
          <>
            <Count value={summary.graded} /> / <Count value={summary.total} />
          </>
        )
      },
      meta: { headerClassName: "text-right", cellClassName: "text-right tabular-nums" },
    }),
    columnHelper.display({
      id: "actions",
      cell: (context) => (
        <div className="flex justify-end">{renderActions(context.row.original)}</div>
      ),
    }),
  ] as ColumnDef<ConversationRunOutputDto, unknown>[]
}
