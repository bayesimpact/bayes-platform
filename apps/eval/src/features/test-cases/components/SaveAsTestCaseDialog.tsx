import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@bayes-platform/app-ui/components/dialog"
import type { CampaignSessionParamsDto } from "@bayes-platform/eval-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { LoaderCircleIcon } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { useDraftTestCase, useSaveTestCase } from "../api/mutations"
import type { ReviewedTestCase } from "../schemas"
import {
  type TestCaseDataset,
  type TestCaseJudgement,
  type TestCaseReply,
  testCaseInputOf,
} from "../test-cases"
import { TestCaseDraftError } from "./TestCaseDraftError"
import { TestCaseJudgeStep } from "./TestCaseJudgeStep"
import { TestCaseReviewStep } from "./TestCaseReviewStep"

export type SaveAsTestCaseDialogProps = {
  session: CampaignSessionParamsDto
  reply: TestCaseReply
  datasets: TestCaseDataset[]
  /** Whether the person may create a dataset for the record. */
  canCreateDataset: boolean
  onClose: () => void
}

/**
 * Turns a reply into a record of a conversation dataset, in two steps, as the Studio does: the
 * person judges the answer, then reviews the input and the expected answer drafted for the record.
 * It is mounted while it shows, so each opening starts from the first step.
 */
export function SaveAsTestCaseDialog({
  session,
  reply,
  datasets,
  canCreateDataset,
  onClose,
}: SaveAsTestCaseDialogProps) {
  const { t } = useLingui()
  const draft = useDraftTestCase(session, reply)
  const save = useSaveTestCase(session)
  // What the person settled in the first step, and whether they are on it.
  const [judgement, setJudgement] = useState<TestCaseJudgement | null>(null)
  const [isJudging, setIsJudging] = useState(true)

  const handleJudged = (judged: TestCaseJudgement) => {
    setJudgement(judged)
    setIsJudging(false)
    save.reset()
    draft.mutate(judged)
  }

  const handleSave = (judged: TestCaseJudgement, reviewed: ReviewedTestCase) => {
    const datasetName = judged.dataset.name
    save.mutate(testCaseInputOf(judged, reviewed), {
      onSuccess: () => {
        toast.success(t`Test case saved to ${datasetName}`)
        onClose()
      },
    })
  }

  return (
    <Dialog
      open
      onOpenChange={(isOpen) => {
        // A save on its way ends first, so its outcome is always told.
        if (!isOpen && !save.isPending) onClose()
      }}
    >
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 p-0 sm:max-w-2xl">
        <DialogHeader className="shrink-0 p-6 pb-4">
          <DialogTitle>
            <Trans>Save as test case</Trans>
          </DialogTitle>
          <DialogDescription>
            {!isJudging && draft.data ? (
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
              answer={reply.answer}
              datasets={datasets}
              canCreateDataset={canCreateDataset}
              judgement={judgement}
              onCancel={onClose}
              onSubmit={handleJudged}
            />
          ) : draft.data ? (
            <TestCaseReviewStep
              session={session}
              agentMessageId={reply.agentMessageId}
              judgement={judgement}
              inputDraft={draft.data.inputDraft}
              expectedOutput={draft.data.expectedOutput}
              isSaving={save.isPending}
              hasSaveFailed={save.isError}
              onBack={() => setIsJudging(true)}
              onSave={(reviewed) => handleSave(judgement, reviewed)}
            />
          ) : draft.error ? (
            <TestCaseDraftError
              error={draft.error}
              onBack={() => setIsJudging(true)}
              onRetry={() => draft.mutate(judgement)}
              onClose={onClose}
            />
          ) : (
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
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
