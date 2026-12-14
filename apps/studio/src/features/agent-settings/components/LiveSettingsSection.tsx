import { Button } from "@bayes-platform/app-ui/components/button"
import { Trans } from "@lingui/react/macro"
import { ZapIcon } from "lucide-react"
import { type ReactNode, useState } from "react"
import { ConfirmDialog } from "@/components/shared/ConfirmDialog"

export type LiveSettingsSectionProps = {
  /** Whether the tab holds changes not saved yet. */
  hasChanges: boolean
  isSaving: boolean
  /** Whether the changes can be saved as they are. */
  isValid: boolean
  /** Whether the last save failed. */
  hasFailed: boolean
  /** A person who may not change the agent reads the settings, with no way to save. */
  isDisabled: boolean
  onSave: () => void
  /** Puts the tab back as it was last saved. */
  onReset: () => void
  children: ReactNode
}

/**
 * A tab whose settings are not part of the draft (the sub-agents, the embedding), as the Studio
 * of apps/web frames them. Their changes apply in production as soon as they are saved, so
 * nothing saves by itself: the notice, Cancel and Save stay in view above the settings while
 * they scroll, and a save asks first.
 */
export function LiveSettingsSection({
  hasChanges,
  isSaving,
  isValid,
  hasFailed,
  isDisabled,
  onSave,
  onReset,
  children,
}: LiveSettingsSectionProps) {
  const [isConfirming, setIsConfirming] = useState(false)
  return (
    <div className="flex flex-col gap-4">
      <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 bg-background py-2">
        <p className="flex items-center gap-1.5 text-sm text-amber-700 dark:text-amber-400">
          <ZapIcon aria-hidden className="size-3.5 shrink-0" />
          <span>
            <Trans>Changes here apply to the agent in production as soon as you save.</Trans>
          </span>
        </p>
        {isDisabled ? null : (
          <div className="flex shrink-0 items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSaving || !hasChanges}
              onClick={onReset}
            >
              <Trans>Cancel</Trans>
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={isSaving || !hasChanges || !isValid}
              onClick={() => setIsConfirming(true)}
            >
              <Trans comment="Saves settings that apply at once, outside the draft">Save</Trans>
            </Button>
          </div>
        )}
      </div>
      {hasFailed ? (
        <p role="alert" className="text-sm text-destructive">
          <Trans>These changes could not be saved. Try again.</Trans>
        </p>
      ) : null}
      {children}
      <ConfirmDialog
        isOpen={isConfirming}
        onOpenChange={setIsConfirming}
        title={<Trans>Apply these settings now?</Trans>}
        description={
          <Trans>
            These changes apply to the agent{" "}
            <strong className="font-semibold text-foreground">in production</strong> as soon as you
            save.
          </Trans>
        }
        confirmLabel={
          <Trans comment="Saves settings that apply at once, outside the draft">Save</Trans>
        }
        isPending={isSaving}
        onConfirm={() => {
          setIsConfirming(false)
          onSave()
        }}
      />
    </div>
  )
}
