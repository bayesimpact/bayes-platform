import { Button } from "@bayes-platform/app-ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@bayes-platform/app-ui/components/dropdown-menu"
import { HeaderActions } from "@bayes-platform/app-ui/compositions/HeaderActions"
import { openBlankTab } from "@bayes-platform/frontend-lib"
import type {
  AgentParamsDto,
  CsvExtractionRunDetailOutputDto,
} from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { DownloadIcon, EllipsisIcon, RotateCcwIcon, Trash2Icon } from "lucide-react"
import { toast } from "sonner"
import {
  useCancelCsvExtraction,
  useOpenExtractionFile,
  useRetryCsvExtraction,
} from "../api/mutations"
import { isCsvRunLive } from "../api/queries"
import { StopCsvRunButton } from "./StopCsvRunButton"

export type CsvRunActionsProps = {
  agent: AgentParamsDto
  run: CsvExtractionRunDetailOutputDto
  onDelete: () => void
}

/**
 * The actions of a CSV run, in the bar above the page: stopping it while it runs, after a
 * confirmation, trying again once it failed, downloading its results file once there is one, and
 * deleting it.
 */
export function CsvRunActions({ agent, run, onDelete }: CsvRunActionsProps) {
  const { t } = useLingui()
  const cancel = useCancelCsvExtraction(agent)
  const retry = useRetryCsvExtraction(agent)
  const openFile = useOpenExtractionFile(agent)
  const isLive = isCsvRunLive(run.status)

  const handleDownload = () =>
    openFile.mutate(
      { file: { kind: "csvResults", csvRunId: run.id }, tab: openBlankTab() },
      { onError: () => toast.error(t`The results file could not be opened.`) },
    )

  return (
    <HeaderActions>
      {isLive ? (
        <StopCsvRunButton
          isStopping={cancel.isPending}
          hasFailed={cancel.isError}
          onConfirm={() =>
            cancel.mutate(run.id, {
              onSuccess: () => toast.success(t`The run stopped. The rows done stay.`),
            })
          }
        />
      ) : null}
      {run.status === "failed" ? (
        <Button
          variant="outline"
          size="sm"
          disabled={retry.isPending}
          onClick={() =>
            retry.mutate(run.id, {
              onSuccess: () => toast.success(t`The run started again.`),
              onError: () => toast.error(t`The run could not start again. Try again.`),
            })
          }
        >
          <RotateCcwIcon aria-hidden />
          <span className="max-sm:sr-only">
            <Trans>Try again</Trans>
          </span>
        </Button>
      ) : null}
      {run.csvExportDocumentId && !isLive ? (
        <Button variant="outline" size="sm" onClick={handleDownload}>
          <DownloadIcon aria-hidden />
          <span className="max-sm:sr-only">
            <Trans>Download the results</Trans>
          </span>
        </Button>
      ) : null}
      <DropdownMenu>
        <DropdownMenuTrigger
          render={<Button variant="ghost" size="icon-sm" aria-label={t`More actions`} />}
        >
          <EllipsisIcon aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem variant="destructive" onClick={onDelete}>
            <Trash2Icon aria-hidden />
            <Trans>Delete</Trans>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </HeaderActions>
  )
}
