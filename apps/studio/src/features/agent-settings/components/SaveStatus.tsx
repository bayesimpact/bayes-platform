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
}

/**
 * Where the panel stands with its changes, at its foot, said to screen readers as it turns, as
 * the Studio of apps/web says it. While nothing differs from a saved version, there is no draft:
 * it names that version, in green when it is in production. Once a change is saved, the draft
 * exists, and it says so in the draft's amber.
 */
export function SaveStatus({ state, version }: SaveStatusProps) {
  const revision = version.revision
  const status = versionStatusOf(version)
  return (
    <output
      className={cn(
        "flex items-center gap-1.5 text-xs text-muted-foreground",
        state === "saved" && "font-medium",
        state === "saved" && status === "draft" && DRAFT_TEXT_CLASSES,
        state === "saved" && status === "production" && PRODUCTION_TEXT_CLASSES,
      )}
    >
      {state === "saved" ? (
        status === "draft" ? (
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
        )
      ) : state === "saving" ? (
        <>
          <LoaderCircleIcon
            aria-hidden
            className="size-3.5 animate-spin motion-reduce:animate-none"
          />
          <Trans>Saving…</Trans>
        </>
      ) : (
        <>
          <CircleAlertIcon aria-hidden className="size-3.5 text-destructive" />
          <Trans>This change could not be saved</Trans>
        </>
      )}
    </output>
  )
}
