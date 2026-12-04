import { Button } from "@bayes-platform/app-ui/components/button"
import type { AgentVersionOutputDto } from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import { cn } from "cn"
import { CircleAlertIcon, CircleCheckIcon, LoaderCircleIcon } from "lucide-react"
import { VersionStatusMark } from "@/components/shared/VersionStatusMark"
import { DRAFT_TEXT_CLASSES, PRODUCTION_TEXT_CLASSES, versionStatusOf } from "@/lib/version-status"
import type { SaveState } from "../hooks/use-autosaved-settings"

export type SaveStatusProps = {
  state: SaveState
  /** The version the panel edits: the draft, or the newest saved one while there is no draft. */
  version: Pick<AgentVersionOutputDto, "revision" | "isDraft" | "isProduction">
  /** Tries again a save the API refused or that did not reach it: `undefined` when none did. */
  onRetry?: () => void
  /** Opens the history of the versions, where the draft is saved as a version. */
  onShowVersions: () => void
}

/**
 * Where the panel stands with its changes, at its foot, said to screen readers as it turns, as
 * the Studio of apps/web says it. While nothing differs from a saved version, there is no draft:
 * it names that version, in green when it is in production. Once a change is saved, the draft
 * exists, and it says so in the draft's amber. What is saved opens the history of the versions.
 */
export function SaveStatus({ state, version, onRetry, onShowVersions }: SaveStatusProps) {
  const revision = version.revision
  const status = versionStatusOf(version)
  if (state === "unsaved") {
    return (
      <output className="flex items-center gap-1.5 text-xs text-destructive">
        <CircleAlertIcon aria-hidden className="size-3.5" />
        <Trans>Unsaved changes</Trans>
        {onRetry ? (
          <Button type="button" variant="ghost" size="xs" onClick={onRetry}>
            <Trans>Retry</Trans>
          </Button>
        ) : null}
      </output>
    )
  }
  if (state === "saving") {
    return (
      <output className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <LoaderCircleIcon
          aria-hidden
          className="size-3.5 animate-spin motion-reduce:animate-none"
        />
        <Trans>Saving…</Trans>
      </output>
    )
  }
  return (
    <output>
      <button
        type="button"
        aria-haspopup="dialog"
        className={cn(
          "flex items-center gap-1.5 rounded-sm text-xs font-medium text-muted-foreground hover:underline",
          status === "draft" && DRAFT_TEXT_CLASSES,
          status === "production" && PRODUCTION_TEXT_CLASSES,
        )}
        onClick={onShowVersions}
      >
        {status === "draft" ? (
          <>
            <CircleCheckIcon aria-hidden className="size-3.5" />
            <Trans>Draft saved</Trans>
          </>
        ) : (
          <>
            <VersionStatusMark status={status} />
            {status === "production" ? (
              <Trans>v{revision} · in production</Trans>
            ) : (
              <Trans comment="A saved version of an agent's settings, with no draft after it">
                v{revision} · saved
              </Trans>
            )}
          </>
        )}
      </button>
    </output>
  )
}
