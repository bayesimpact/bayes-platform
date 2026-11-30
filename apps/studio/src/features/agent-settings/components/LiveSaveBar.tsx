import { Button } from "@bayes-platform/app-ui/components/button"
import { Trans } from "@lingui/react/macro"

export type LiveSaveBarProps = {
  /** Whether the tab holds changes not saved yet. */
  hasChanges: boolean
  isSaving: boolean
  /** Whether the changes can be saved as they are. */
  isValid: boolean
  /** Whether the last save failed. */
  hasFailed: boolean
  onSave: () => void
  onReset: () => void
}

/**
 * The foot of a tab whose settings are not part of the draft: nothing saves by itself there,
 * since a save applies in production at once. The person saves, or puts the tab back.
 */
export function LiveSaveBar({
  hasChanges,
  isSaving,
  isValid,
  hasFailed,
  onSave,
  onReset,
}: LiveSaveBarProps) {
  return (
    <div className="flex flex-col gap-2 border-t pt-4">
      {hasFailed ? (
        <p role="alert" className="text-sm text-destructive">
          <Trans>These changes could not be saved. Try again.</Trans>
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          disabled={!hasChanges || !isValid || isSaving}
          onClick={onSave}
        >
          <Trans comment="Saves settings that apply at once, outside the draft">Save</Trans>
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!hasChanges || isSaving}
          onClick={onReset}
        >
          <Trans comment="Puts a tab's settings back as they were last saved">Reset</Trans>
        </Button>
      </div>
    </div>
  )
}
