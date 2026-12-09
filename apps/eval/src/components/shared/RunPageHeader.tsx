import { Badge } from "@bayes-platform/app-ui/components/badge"
import { Button } from "@bayes-platform/app-ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@bayes-platform/app-ui/components/dropdown-menu"
import type { AgentParamsDto } from "@bayes-platform/eval-contracts"
import { durationOf, fullDateTimeOf } from "@bayes-platform/frontend-lib"
import { Plural, Trans, useLingui } from "@lingui/react/macro"
import { Link, useNavigate } from "@tanstack/react-router"
import {
  CircleAlertIcon,
  EllipsisIcon,
  LoaderCircleIcon,
  RotateCwIcon,
  Trash2Icon,
} from "lucide-react"
import { type ReactNode, useState } from "react"
import { toast } from "sonner"
import { isRunActive, type RunSummary } from "@/lib/run-status"
import { shortIdOf } from "@/lib/short-id"
import { BackLink } from "./BackLink"
import { ConfirmDialog } from "./ConfirmDialog"
import { DeleteRunDialog } from "./DeleteRunDialog"
import type { MutationLike } from "./mutation-like"
import { PageHeader } from "./PageHeader"
import { RunStatusBadge } from "./RunStatusBadge"
import { SidePanelToggle } from "./SidePanelToggle"

export type RunPageHeaderProps = {
  agentParams: AgentParamsDto
  datasetId: string
  /** The run: one of a series has the id of its series. */
  run: RunSummary & { seriesId: string | null }
  /** How many records of the run still wait for their answer: none hides the badge. */
  remainingCount: number
  /** Under the title: the dataset the run asked, the agent and its version. */
  description: ReactNode
  /** The side panel of the page: whether it shows, and the name of what it holds. */
  panel: { isOpen: boolean; onToggle: () => void; label: ReactNode }
  /** Stops the run, for who may; none hides the action. */
  cancelRun: MutationLike<string> | null
  /** Asks again the records that failed, for who may and when some did; none hides the action. */
  retryRun: MutationLike<string> | null
  /**
   * Deletes the run, for who may; none hides the action. A run of a series is not deleted alone:
   * a note leads to its series instead.
   */
  deleteRun: MutationLike<string> | null
}

/**
 * The top of a run's page, for an agent of any type: the way back to the runs of its dataset, its
 * id, when it started, where it stands, how long it took, and what a person does with it: open
 * the side panel, stop it, ask its failures again, delete it. A run of a series leads to its series,
 * which is deleted whole.
 */
export function RunPageHeader({
  agentParams,
  datasetId,
  run,
  remainingCount,
  description,
  panel,
  cancelRun,
  retryRun,
  deleteRun,
}: RunPageHeaderProps) {
  const { t, i18n } = useLingui()
  const navigate = useNavigate()
  const [confirming, setConfirming] = useState<"cancel" | "delete" | null>(null)
  const isActive = isRunActive(run.status)
  // A series is deleted whole, so that its figures always cover all its runs.
  const seriesId = run.seriesId
  const runDelete = seriesId === null ? deleteRun : null
  const seriesParams = seriesId === null ? null : { ...agentParams, datasetId, seriesId }
  const datasetRuns = {
    to: "/o/$organizationId/p/$projectId/a/$agentId/evaluations/$datasetId",
    params: { ...agentParams, datasetId },
    search: { tab: "runs" },
  } as const
  const started = fullDateTimeOf(run.createdAt, i18n.locale)
  const runId = shortIdOf(run.id)
  // From its creation to its last change: a run that is over changes no more.
  const took = durationOf(run.updatedAt - run.createdAt, i18n.locale)
  return (
    <>
      <PageHeader
        back={
          <BackLink {...datasetRuns}>
            <Trans comment="The link back from a run to the runs of its dataset">Runs</Trans>
          </BackLink>
        }
        title={
          <Trans comment="The title of a run's page, by when it started">Run of {started}</Trans>
        }
        eyebrow={
          <Badge
            variant="outline"
            className="font-mono"
            title={run.id}
            aria-label={t`Run ${runId}`}
          >
            {runId}
          </Badge>
        }
        badge={
          <>
            <RunStatusBadge status={run.status} />
            {isActive ? null : (
              <Badge variant="outline">
                <Trans comment="How long a run took, such as: Took 2 min 5 sec">Took {took}</Trans>
              </Badge>
            )}
            {remainingCount > 0 ? (
              // While the run goes on, they wait their turn; once it is over, they were left out.
              <Badge variant="outline">
                {isActive ? (
                  <LoaderCircleIcon aria-hidden className="animate-spin" />
                ) : (
                  <CircleAlertIcon aria-hidden />
                )}
                <Plural
                  value={remainingCount}
                  one="# record remaining"
                  other="# records remaining"
                />
              </Badge>
            ) : null}
          </>
        }
        description={description}
        actions={
          <>
            <SidePanelToggle isOpen={panel.isOpen} onToggle={panel.onToggle}>
              {panel.label}
            </SidePanelToggle>
            {cancelRun && isActive ? (
              <Button variant="outline" onClick={() => setConfirming("cancel")}>
                <Trans comment="Stops a run under way">Cancel the run</Trans>
              </Button>
            ) : null}
            {retryRun || runDelete ? (
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={<Button variant="outline" size="icon" aria-label={t`More actions`} />}
                >
                  <EllipsisIcon aria-hidden />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {retryRun ? (
                    <DropdownMenuItem
                      disabled={retryRun.isPending}
                      onClick={() =>
                        retryRun.mutate(run.id, {
                          onSuccess: () => toast.success(t`The run started again.`),
                          onError: () => toast.error(t`The run could not start again. Try again.`),
                        })
                      }
                    >
                      <RotateCwIcon aria-hidden />
                      <Trans comment="Asks again the records of a run that failed">Retry</Trans>
                    </DropdownMenuItem>
                  ) : null}
                  {runDelete ? (
                    <DropdownMenuItem variant="destructive" onClick={() => setConfirming("delete")}>
                      <Trash2Icon aria-hidden />
                      <Trans comment="Deletes a run">Delete</Trans>
                    </DropdownMenuItem>
                  ) : null}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </>
        }
      />
      {cancelRun ? (
        <ConfirmDialog
          isOpen={confirming === "cancel"}
          onOpenChange={(isOpen) => setConfirming(isOpen ? "cancel" : null)}
          title={<Trans>Cancel this run?</Trans>}
          description={
            <Trans>
              The records not asked yet stay without an answer. The answers already graded are kept.
            </Trans>
          }
          confirmLabel={<Trans comment="Stops a run under way">Cancel the run</Trans>}
          dismissLabel={
            <Trans comment="Gives up cancelling a run under way">Keep it running</Trans>
          }
          isDestructive
          isPending={cancelRun.isPending}
          onConfirm={() =>
            cancelRun.mutate(run.id, {
              onSuccess: () => {
                toast.success(t`The run was cancelled.`)
                setConfirming(null)
              },
              onError: () => toast.error(t`The run could not be cancelled. Try again.`),
            })
          }
        />
      ) : null}
      {deleteRun && seriesParams ? (
        <p className="text-sm text-muted-foreground">
          <Trans comment="Instead of Delete on the page of a run of a series, which is deleted whole">
            This run belongs to a series:{" "}
            <Link
              to="/o/$organizationId/p/$projectId/a/$agentId/evaluations/$datasetId/series/$seriesId"
              params={seriesParams}
              className="font-medium text-foreground underline-offset-4 hover:underline"
            >
              delete the series
            </Link>
            .
          </Trans>
        </p>
      ) : null}
      {runDelete ? (
        <DeleteRunDialog
          runId={confirming === "delete" ? run.id : null}
          onClose={() => setConfirming(null)}
          deleteRun={runDelete}
          onDeleted={() => void navigate(datasetRuns)}
        />
      ) : null}
    </>
  )
}
