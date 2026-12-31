import { Button } from "@bayes-platform/app-ui/components/button"
import {
  type AgentParamsDto,
  type ConversationDatasetSubsetOutputDto,
  EVALUATION_CONVERSATION_RUN_DELETE_PERMISSION,
  EVALUATION_EXTRACTION_RUN_DELETE_PERMISSION,
  type EvaluationScheduleInputDto,
  type ExtractionDatasetColumnDto,
  type ScheduleStatusDto,
} from "@bayes-platform/eval-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { toast } from "sonner"
import { TableLoadError } from "@/components/shared/TableLoadError"
import { type EvaluationAgent, hasProjectPermission } from "@/features/agents"
import { useDeleteSchedule } from "../api/mutations"
import { schedulesQueryOptions } from "../api/queries"
import { weekdayName } from "../weekday"

type ScheduleListProps = {
  agent: EvaluationAgent
  params: AgentParamsDto
  columns?: readonly ExtractionDatasetColumnDto[]
  subsets?: readonly ConversationDatasetSubsetOutputDto[]
  datasetId: string
  kind: EvaluationScheduleInputDto["kind"]
}
export function ScheduleList({
  agent,
  params,
  datasetId,
  kind,
  columns,
  subsets,
}: ScheduleListProps) {
  const { i18n, t } = useLingui()
  const [confirming, setConfirming] = useState<string | null>(null)
  const remove = useDeleteSchedule(params, kind)
  // useQuery: schedules are optional. A failed list must leave the manual run available.
  const schedules = useQuery(schedulesQueryOptions(params, kind))
  const canDelete = hasProjectPermission(
    agent.project,
    kind === "conversation"
      ? EVALUATION_CONVERSATION_RUN_DELETE_PERMISSION
      : EVALUATION_EXTRACTION_RUN_DELETE_PERMISSION,
  )
  const entries =
    schedules.data?.filter(
      (entry) => entry.agentId === params.agentId && entry.datasetId === datasetId,
    ) ?? []
  const statuses: Record<ScheduleStatusDto, string> = {
    waiting: t`Waiting for first run`,
    dispatching: t({ message: "Starting", comment: "A scheduled evaluation is starting" }),
    launched: t({ message: "Started", comment: "A scheduled evaluation started" }),
    unchanged: t`Skipped because production is unchanged`,
    empty: t`Skipped because there are no records`,
    incompatible: t`Skipped because the field mapping is outdated`,
    disabled: t`Paused due to permissions or workspace settings`,
    retrying: t`Retry scheduled`,
    failed: t`Could not start. Check the configuration.`,
  }
  return (
    <>
      {schedules.isError ? (
        <TableLoadError onRetry={() => void schedules.refetch()}>
          <Trans>Could not load schedules.</Trans>
        </TableLoadError>
      ) : null}
      {entries.length > 0 ? (
        <div className="flex flex-col gap-2 rounded-md border p-3 text-sm">
          <strong>
            <Trans>Weekly schedules</Trans>
          </strong>
          {entries.map((entry) => {
            const { lastRevision, subsetId } = entry
            const recordLimit = entry.recordLimit === null ? null : i18n.number(entry.recordLimit)
            const scope =
              subsetId === null
                ? t`Whole dataset`
                : (subsets?.find((subset) => subset.id === subsetId)?.name ?? t`Unavailable subset`)
            return (
              <fieldset
                key={entry.id}
                aria-label={entry.description ?? entry.time}
                className="flex items-start justify-between gap-2 border-t pt-2"
              >
                <div className="flex min-w-0 flex-col gap-1 wrap-anywhere">
                  {entry.description && <strong>{entry.description}</strong>}
                  <span>
                    {weekdayName(i18n, entry.weekday)} · {entry.time} ({entry.timeZone}) · ×
                    {i18n.number(entry.repetitions)}
                  </span>
                  <span>
                    {scope}
                    {recordLimit !== null && (
                      <>
                        {" "}
                        · <Trans>Record limit {recordLimit}</Trans>
                      </>
                    )}
                    {entry.judgeModel && <> · {entry.judgeModel}</>}
                    {entry.keyMapping.map(({ agentOutputKey, mode, datasetColumnId }) => (
                      <span key={agentOutputKey}>
                        {" "}
                        · {agentOutputKey} →{" "}
                        {mode === "fyi"
                          ? t`Only shown`
                          : (columns?.find((column) => column.id === datasetColumnId)?.finalName ??
                            datasetColumnId)}
                      </span>
                    ))}
                  </span>
                  {entry.judgeInstructions && (
                    <details>
                      <summary className="cursor-pointer">
                        <Trans>Judge instructions</Trans>
                      </summary>
                      <p className="whitespace-pre-wrap">{entry.judgeInstructions}</p>
                    </details>
                  )}
                  <span>{statuses[entry.status]}</span>
                  <span className="text-muted-foreground">
                    <Trans>Next check</Trans> ·{" "}
                    {i18n.date(entry.nextRunAt, {
                      dateStyle: "medium",
                      timeStyle: "short",
                      timeZone: entry.timeZone,
                    })}
                    {entry.lastRunAt !== null ? (
                      <>
                        {" "}
                        · <Trans>Last run</Trans> ·{" "}
                        {i18n.date(entry.lastRunAt, {
                          dateStyle: "medium",
                          timeStyle: "short",
                          timeZone: entry.timeZone,
                        })}
                        {lastRevision !== null && <> · V{i18n.number(lastRevision)}</>}
                      </>
                    ) : null}
                  </span>
                </div>
                {canDelete ? (
                  confirming === entry.id ? (
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setConfirming(null)}
                      >
                        <Trans>Cancel</Trans>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        disabled={remove.isPending}
                        onClick={() =>
                          remove.mutate(entry.id, {
                            onError: () => toast.error(t`Could not delete the schedule.`),
                          })
                        }
                      >
                        <Trans>Delete schedule</Trans>
                      </Button>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setConfirming(entry.id)}
                    >
                      <Trans>Delete</Trans>
                    </Button>
                  )
                ) : null}
              </fieldset>
            )
          })}
        </div>
      ) : null}
    </>
  )
}
