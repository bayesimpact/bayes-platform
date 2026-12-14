import { Badge } from "@bayes-platform/app-ui/components/badge"
import { Button } from "@bayes-platform/app-ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@bayes-platform/app-ui/components/dropdown-menu"
import type {
  AgentParamsDto,
  AgentVersionOutputDto,
  ConversationRunSeriesOutputDto,
} from "@bayes-platform/eval-contracts"
import { fullDateTimeOf } from "@bayes-platform/frontend-lib"
import { Trans, useLingui } from "@lingui/react/macro"
import { useNavigate } from "@tanstack/react-router"
import { EllipsisIcon, Trash2Icon } from "lucide-react"
import { type ReactNode, useState } from "react"
import { toast } from "sonner"
import { shortIdOf } from "@/lib/short-id"
import { AgentVersionsSheet } from "./AgentVersionsSheet"
import { BackLink } from "./BackLink"
import { ConfirmDialog } from "./ConfirmDialog"
import type { MutationLike } from "./mutation-like"
import { PageHeader } from "./PageHeader"
import { RunStatusBadge } from "./RunStatusBadge"
import { RunVersionButton } from "./RunVersionButton"

export type RunSeriesPageHeaderProps = {
  agentParams: AgentParamsDto
  /** The dataset the series asked: its id, for the way back, and its name. */
  dataset: { id: string; name: string }
  /** The subset of the dataset every run asked alone: none when they asked the whole dataset. */
  subsetName?: string | null
  /** What the top of the page reads of a series, whatever the type of its agent. */
  series: Pick<
    ConversationRunSeriesOutputDto,
    "id" | "status" | "repetitions" | "description" | "createdAt"
  >
  /** The agent's name, and the revision of the version every run of the series asked. */
  agentName: string
  revision: number
  /** The saved versions of the agent, which the version opens. */
  versions: AgentVersionOutputDto[]
  /** What else the runs used: the judge, or the fields compared. */
  facts: ReactNode
  /** Stops the runs of the series, for who may; none hides the action. */
  cancelSeries: MutationLike<string> | null
  /** Deletes the series with its runs, for who may; none hides the action. */
  deleteSeries: MutationLike<string> | null
}

/**
 * The top of a series' page, for an agent of any type: the way back to the runs of its dataset,
 * how many runs it holds, where it stands, the version its runs asked, which opens the history of
 * the agent's versions, what a person said about it, and what a person does with it: stop it while it runs, delete it.
 */
export function RunSeriesPageHeader({
  agentParams,
  dataset,
  subsetName = null,
  series,
  agentName,
  revision,
  versions,
  facts,
  cancelSeries,
  deleteSeries,
}: RunSeriesPageHeaderProps) {
  const { t, i18n } = useLingui()
  const navigate = useNavigate()
  const [shown, setShown] = useState<"cancel" | "delete" | "version" | null>(null)
  const datasetRuns = {
    to: "/o/$organizationId/p/$projectId/a/$agentId/evaluations/$datasetId",
    params: { ...agentParams, datasetId: dataset.id },
    search: { tab: "runs" },
  } as const
  const isRunning = series.status === "running"
  const runCount = series.repetitions
  const started = fullDateTimeOf(series.createdAt, i18n.locale)
  const seriesId = shortIdOf(series.id)
  const datasetName = dataset.name
  const shownVersion = versions.find((version) => version.revision === revision)
  const version = (
    <RunVersionButton revision={revision} versions={versions} onShow={() => setShown("version")} />
  )
  return (
    <>
      <PageHeader
        back={
          <BackLink {...datasetRuns}>
            <Trans comment="The link back from a series to the runs of its dataset">Runs</Trans>
          </BackLink>
        }
        title={<Trans comment="The title of a series' page">Series of {runCount} runs</Trans>}
        eyebrow={
          <>
            <Badge
              variant="outline"
              className="font-mono"
              title={series.id}
              aria-label={t`Series ${seriesId}`}
            >
              {seriesId}
            </Badge>
            <span className="text-sm text-muted-foreground">
              <Trans comment="When a series started">Started {started}</Trans>
            </span>
          </>
        }
        badge={<RunStatusBadge status={series.status} />}
        description={
          <>
            {subsetName ? (
              <Trans comment="Under the title of a series: the dataset and the subset it asked, and the agent's version">
                {datasetName} › {subsetName} · {agentName}, version {version}
              </Trans>
            ) : (
              <Trans comment="Under the title of a series: the dataset it asked and the agent's version">
                {datasetName} · {agentName}, version {version}
              </Trans>
            )}
            <span className="block text-sm">{facts}</span>
            {series.description ? (
              <span className="mt-1 block text-sm whitespace-pre-wrap text-foreground">
                {series.description}
              </span>
            ) : null}
          </>
        }
        actions={
          <>
            {cancelSeries && isRunning ? (
              <Button variant="outline" onClick={() => setShown("cancel")}>
                <Trans comment="Stops the runs of a series under way">Cancel the series</Trans>
              </Button>
            ) : null}
            {deleteSeries ? (
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={<Button variant="outline" size="icon" aria-label={t`More actions`} />}
                >
                  <EllipsisIcon aria-hidden />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem variant="destructive" onClick={() => setShown("delete")}>
                    <Trash2Icon aria-hidden />
                    <Trans comment="Deletes a series">Delete</Trans>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </>
        }
      />
      {shownVersion ? (
        <AgentVersionsSheet
          isOpen={shown === "version"}
          onOpenChange={(isOpen) => setShown(isOpen ? "version" : null)}
          agentName={agentName}
          versions={versions}
          selectedId={shownVersion.id}
          selectedNote={<Trans>The series used this version</Trans>}
          onSelect={null}
        />
      ) : null}
      {cancelSeries ? (
        <ConfirmDialog
          isOpen={shown === "cancel"}
          onOpenChange={(isOpen) => setShown(isOpen ? "cancel" : null)}
          title={<Trans>Cancel this series?</Trans>}
          description={
            <Trans>
              The runs not over yet stop, and the records they have not asked stay without an
              answer. The answers already graded are kept.
            </Trans>
          }
          confirmLabel={
            <Trans comment="Stops the runs of a series under way">Cancel the series</Trans>
          }
          dismissLabel={
            <Trans comment="Gives up cancelling a series under way">Keep it running</Trans>
          }
          isDestructive
          isPending={cancelSeries.isPending}
          onConfirm={() =>
            cancelSeries.mutate(series.id, {
              onSuccess: () => {
                toast.success(t`The series was cancelled.`)
                setShown(null)
              },
              onError: () => toast.error(t`The series could not be cancelled. Try again.`),
            })
          }
        />
      ) : null}
      {deleteSeries ? (
        <ConfirmDialog
          isOpen={shown === "delete"}
          onOpenChange={(isOpen) => setShown(isOpen ? "delete" : null)}
          title={<Trans>Delete this series?</Trans>}
          description={<Trans>The series, its runs and their results are deleted for good.</Trans>}
          confirmLabel={<Trans>Delete</Trans>}
          isDestructive
          isPending={deleteSeries.isPending}
          onConfirm={() =>
            deleteSeries.mutate(series.id, {
              onSuccess: () => {
                toast.success(t`The series was deleted.`)
                setShown(null)
                void navigate(datasetRuns)
              },
              onError: () => toast.error(t`The series could not be deleted. Try again.`),
            })
          }
        />
      ) : null}
    </>
  )
}
