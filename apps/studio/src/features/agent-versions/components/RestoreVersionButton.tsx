import { Button } from "@bayes-platform/app-ui/components/button"
import type { AgentParamsDto } from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { RotateCcwIcon } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { ConfirmDialog } from "@/components/shared/ConfirmDialog"
import { useRestoreVersion } from "../api/mutations"

export type RestoreVersionButtonProps = {
  agent: AgentParamsDto
  revision: number
  /** Whether the version is the newest one: there is nothing to restore it over. */
  isLatest: boolean
  /** Called once the draft holds the version's settings: what was built on it starts again. */
  onRestored: () => void
}

/** Copies the settings of the version shown into the draft, after a confirmation. */
export function RestoreVersionButton({
  agent,
  revision,
  isLatest,
  onRestored,
}: RestoreVersionButtonProps) {
  const { t } = useLingui()
  const [isConfirming, setIsConfirming] = useState(false)
  const restore = useRestoreVersion(agent)
  return (
    <>
      <Button size="sm" variant="outline" disabled={isLatest} onClick={() => setIsConfirming(true)}>
        <RotateCcwIcon data-icon="inline-start" aria-hidden />
        <Trans>Restore this version</Trans>
      </Button>
      <ConfirmDialog
        isOpen={isConfirming}
        onOpenChange={setIsConfirming}
        title={<Trans>Restore version {revision}?</Trans>}
        description={
          <Trans>
            The settings of version {revision} are copied into the draft, so you can edit them and
            save them as a new version. The version in production does not change.
          </Trans>
        }
        confirmLabel={<Trans>Restore this version</Trans>}
        isPending={restore.isPending}
        onConfirm={() =>
          restore.mutate(revision, {
            onSuccess: () => {
              setIsConfirming(false)
              onRestored()
              toast.success(t`Agent version restored successfully`)
            },
            onError: () => toast.error(t`Agent version restore failed`),
          })
        }
      />
    </>
  )
}
