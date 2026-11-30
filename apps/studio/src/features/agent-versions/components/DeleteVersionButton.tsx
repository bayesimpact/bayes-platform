import { Button } from "@bayes-platform/app-ui/components/button"
import type { AgentParamsDto } from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { Trash2Icon, Undo2Icon } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { ConfirmDialog } from "@/components/shared/ConfirmDialog"
import { useDeleteVersion } from "../api/mutations"
import type { DeleteBlocker } from "../version-comparison"
import { BlockedActionTooltip } from "./BlockedActionTooltip"

export type DeleteVersionButtonProps = {
  agent: AgentParamsDto
  revision: number
  isDraft: boolean
  blocker: DeleteBlocker | null
  /** Called once the draft is discarded: what was built on it starts again. */
  onDraftDiscarded: () => void
}

/**
 * Takes the version shown out of the history, after a confirmation. On the draft it reads
 * "Discard draft": the draft saves itself on every change, so this is how its changes are undone.
 */
export function DeleteVersionButton({
  agent,
  revision,
  isDraft,
  blocker,
  onDraftDiscarded,
}: DeleteVersionButtonProps) {
  const { t } = useLingui()
  const [isConfirming, setIsConfirming] = useState(false)
  const deleteVersion = useDeleteVersion(agent)
  const Icon = isDraft ? Undo2Icon : Trash2Icon
  const label = isDraft ? <Trans>Discard draft</Trans> : <Trans>Delete</Trans>
  const reason =
    blocker === "production" ? (
      <Trans>The agent runs with this version. Put another version in production first.</Trans>
    ) : blocker === "latest" ? (
      <Trans>
        This is the newest version: the next draft starts from it. Save a newer version first.
      </Trans>
    ) : blocker === "neverSaved" ? (
      <Trans>No version was saved yet, so the draft is this agent's only settings.</Trans>
    ) : null

  const handleConfirm = () =>
    deleteVersion.mutate(revision, {
      onSuccess: () => {
        setIsConfirming(false)
        if (isDraft) {
          onDraftDiscarded()
          toast.success(t`Draft discarded`)
        } else {
          toast.success(t`Agent version deleted`)
        }
      },
      onError: () =>
        toast.error(
          isDraft
            ? t`The draft could not be discarded. Try again.`
            : t`The version could not be deleted. Try again.`,
        ),
    })

  return (
    <>
      <BlockedActionTooltip reason={reason}>
        <Button
          size="sm"
          variant="outline"
          className="text-destructive hover:text-destructive"
          disabled={blocker !== null}
          onClick={() => setIsConfirming(true)}
        >
          <Icon data-icon="inline-start" aria-hidden />
          {label}
        </Button>
      </BlockedActionTooltip>
      <ConfirmDialog
        isOpen={isConfirming}
        onOpenChange={setIsConfirming}
        title={
          isDraft ? <Trans>Discard the draft?</Trans> : <Trans>Delete version {revision}?</Trans>
        }
        description={
          isDraft ? (
            <Trans>
              All changes made since the last saved version are lost. The editor goes back to the
              last saved version. The version in production does not change.
            </Trans>
          ) : (
            <Trans>
              Version {revision} leaves the history and cannot be restored. Conversations and
              extractions that used it are not changed.
            </Trans>
          )
        }
        confirmLabel={label}
        isDestructive
        isPending={deleteVersion.isPending}
        onConfirm={handleConfirm}
      />
    </>
  )
}
