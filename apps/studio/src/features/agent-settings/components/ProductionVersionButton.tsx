import { Tooltip, TooltipContent, TooltipTrigger } from "@bayes-platform/app-ui/components/tooltip"
import type { AgentVersionOutputDto } from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import { cn } from "cn"
import { VersionStatusMark } from "@/components/shared/VersionStatusMark"
import { VERSION_BADGE_CLASSES } from "@/lib/version-status"

export type ProductionVersionButtonProps = {
  /** The version every live channel runs, or `undefined` for an agent never saved. */
  production: Pick<AgentVersionOutputDto, "revision" | "name"> | undefined
  /** Opens the history of the versions on a revision, where the one in production is changed. */
  onShowVersions: (revision?: number) => void
}

/**
 * Which saved version is in production, as the Studio of apps/web says it beside the editor: the
 * app, the embed and the public API start new conversations with it. It opens the history of the
 * versions on that version. An agent never saved says that it is not in production.
 */
export function ProductionVersionButton({
  production,
  onShowVersions,
}: ProductionVersionButtonProps) {
  if (!production) {
    return (
      <Tooltip>
        <TooltipTrigger
          render={
            <button
              type="button"
              aria-haspopup="dialog"
              className="inline-flex h-7 items-center rounded-md border border-dashed border-amber-400 px-2 text-xs font-medium text-amber-800 dark:text-amber-300"
              onClick={() => onShowVersions()}
            />
          }
        >
          <Trans>Not in production</Trans>
        </TooltipTrigger>
        <TooltipContent className="max-w-xs text-balance">
          <Trans>
            Save a version to make this agent available in the app, the embed and the public API.
          </Trans>
        </TooltipContent>
      </Tooltip>
    )
  }
  const revision = production.revision
  const name = production.name?.trim()
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            aria-haspopup="dialog"
            className={cn(
              "inline-flex h-7 max-w-full items-center gap-1.5 rounded-md border px-2 text-xs font-medium hover:brightness-95",
              VERSION_BADGE_CLASSES.production,
            )}
            onClick={() => onShowVersions(revision)}
          />
        }
      >
        <VersionStatusMark status="production" />
        <Trans>In production</Trans>
        <span className="font-bold">v{revision}</span>
        {name ? <span className="truncate font-normal">{name}</span> : null}
      </TooltipTrigger>
      <TooltipContent className="max-w-xs text-balance">
        <Trans>Open the version history to change the version in production</Trans>
      </TooltipContent>
    </Tooltip>
  )
}
