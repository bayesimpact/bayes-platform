import { Button } from "@bayes-platform/app-ui/components/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@bayes-platform/app-ui/components/dialog"
import type { ProjectParamsDto, TestCaseDatasetOutputDto } from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { CircleAlertIcon, LoaderCircleIcon } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { useDraftTestCase, useSaveTestCase } from "../api/mutations"
import {
  existingDatasetNameOf,
  type TestCaseJudgement,
  type TestCaseSource,
  testCaseInputOf,
} from "../test-cases"
import { TestCaseJudgeStep } from "./TestCaseJudgeStep"
import { TestCaseReviewStep } from "./TestCaseReviewStep"

export type SaveAsTestCaseDialogProps = {
  project: ProjectParamsDto
  source: TestCaseSource
  datasets: TestCaseDatasetOutputDto[]
  /** Whether the person may create a dataset for the record. */
  canCreateDataset: boolean
  onClose: () => void
}

/**
 * Turns a reply of an agent into a record of a conversation dataset, in two steps, as the Studio
 * of apps/web does: the person judges the answer, then reviews the input and the expected answer
 * an LLM proposes. It is mounted while it shows, so each opening starts from the first step.
 */
export function SaveAsTestCaseDialog({
  project,
  source,
  datasets: currentDatasets,
  canCreateDataset,
  onClose,
}: SaveAsTestCaseDialogProps) {
  const { t } = useLingui()
  // The list as the dialog opened: a dataset deleted meanwhile keeps its name, and the save says
  // it failed.
  const [datasets] = useState(currentDatasets)
  const draft = useDraftTestCase(project, source)
  const save = useSaveTestCase(project)
  // What the person settled in the first step, and whether they are back on it.
  const [judgement, setJudgement] = useState<TestCaseJudgement | null>(null)
  const [isJudging, setIsJudging] = useState(true)

  const handleJudged = (judged: TestCaseJudgement) => {
    setJudgement(judged)
    setIsJudging(false)
    save.reset()
    draft.mutate(judged)
  }

  const datasetNameOf = (judged: TestCaseJudgement) =>
    judged.target.kind === "new"
      ? judged.target.name
      : existingDatasetNameOf(judged.target.datasetId, datasets)
  /** The dataset as the review names it: one the save creates says so. */
  const reviewedDatasetNameOf = (judged: TestCaseJudgement) => {
    if (judged.target.kind !== "new") return datasetNameOf(judged)
    const datasetName = judged.target.name
    return t({
      message: `${datasetName} (new)`,
      comment: "A dataset that saving the test case creates, named before it exists",
    })
  }
  const isReviewing = !isJudging && judgement !== null && draft.data !== undefined

  return (
    <Dialog
      open
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose()
      }}
    >
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 p-0 sm:max-w-2xl">
        <DialogHeader className="shrink-0 p-6 pb-4">
          <DialogTitle>
            <Trans>Save as test case</Trans>
          </DialogTitle>
          <DialogDescription>
            {isReviewing ? (
              <Trans>
                Check what the dataset will hold. A run sends the input to the agent and grades its
                answer against the expected one.
              </Trans>
            ) : (
              <Trans>
                Turn this answer into a test case, replayed every time the dataset runs.
              </Trans>
            )}
          </DialogDescription>
        </DialogHeader>
        <div className="overflow-y-auto px-6 pb-6">
          {isJudging || judgement === null ? (
            <TestCaseJudgeStep
              source={source}
              datasets={datasets}
              canCreateDataset={canCreateDataset}
              judgement={judgement}
              onCancel={onClose}
              onSubmit={handleJudged}
            />
          ) : draft.isPending ? (
            <output className="flex flex-col items-center gap-3 py-12 text-sm text-muted-foreground">
              <LoaderCircleIcon
                aria-hidden
                className="size-5 animate-spin motion-reduce:animate-none"
              />
              {judgement.verdict === "good" ? (
                <Trans>Drafting the test case…</Trans>
              ) : (
                <Trans>Drafting the test case and the answer to aim for…</Trans>
              )}
            </output>
          ) : draft.data ? (
            <TestCaseReviewStep
              project={project}
              agentMessageId={source.agentMessageId}
              judgement={judgement}
              datasetName={reviewedDatasetNameOf(judgement)}
              inputDraft={draft.data.inputDraft}
              expectedOutput={draft.data.expectedOutput}
              isSaving={save.isPending}
              hasSaveFailed={save.isError}
              onBack={() => setIsJudging(true)}
              onSave={(reviewed) =>
                save.mutate(testCaseInputOf(source, judgement, reviewed), {
                  onSuccess: () => {
                    const name = datasetNameOf(judgement)
                    toast.success(t`Test case saved to ${name}`)
                    onClose()
                  },
                })
              }
            />
          ) : (
            <div className="flex flex-col gap-5">
              <div
                role="alert"
                className="flex items-start gap-3 rounded-lg border border-destructive/30 px-4 py-3 text-sm text-destructive"
              >
                <CircleAlertIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
                <div className="flex flex-col gap-1">
                  <p className="font-medium">
                    <Trans>The test case could not be drafted</Trans>
                  </p>
                  <p>
                    <Trans>
                      The LLM did not answer. Try again, or go back and change your choices.
                    </Trans>
                  </p>
                </div>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setIsJudging(true)}>
                  <Trans comment="Goes back to the step before, in a dialog">Back</Trans>
                </Button>
                <Button type="button" onClick={() => draft.mutate(judgement)}>
                  <Trans>Retry</Trans>
                </Button>
              </DialogFooter>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
