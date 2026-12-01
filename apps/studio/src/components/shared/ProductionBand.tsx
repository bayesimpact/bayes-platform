import { Tooltip, TooltipContent, TooltipTrigger } from "@bayes-platform/app-ui/components/tooltip"
import { Trans, useLingui } from "@lingui/react/macro"
import { cn } from "cn"
import { VERSION_BADGE_CLASSES, VERSION_HOVER_CLASSES } from "@/lib/version-status"
import { VersionStatusMark } from "./VersionStatusMark"

export type ProductionBandProps = {
  /** The version every live channel runs, or `null` for an agent never saved. */
  production: { revision: number; name: string | null; description: string | null } | null
  /**
   * Opens the history of the versions, on the one in production when there is one. None for a
   * person who may not change the agent: the band then only says which version it is.
   */
  onShowVersions?: (revision?: number) => void
}

/** The shape the mark of the band shares, whether it is a button or not. */
const MARK_CLASSES =
  "inline-flex h-7 max-w-2/3 min-w-0 shrink-0 items-center gap-1.5 rounded-md border px-2 font-medium"

/** The mark of an agent with no version in production: dashed, in the draft's amber. */
const NOT_IN_PRODUCTION_CLASSES =
  "border-dashed border-amber-400 text-amber-800 dark:border-amber-700 dark:text-amber-300"

/**
 * The band of an agent's playground that says which saved version every live channel runs with,
 * as the Studio of apps/web says it under the header of an agent's page: its number, its name
 * and its description, then what being in production means. An agent never saved says that it
 * is not in production, and how to get there. For a person who may change the agent, the mark
 * opens the history of the versions, where the version in production is changed. The band is
 * one line, which truncates: the playground has little room above a conversation.
 */
export function ProductionBand({ production, onShowVersions }: ProductionBandProps) {
  const { t } = useLingui()
  if (!production) {
    const explanation = t`Save a version to make this agent available in the app, the embed and the public API.`
    return (
      <div className="flex min-w-0 items-center gap-3 text-xs">
        {onShowVersions ? (
          <button
            type="button"
            aria-haspopup="dialog"
            className={cn(
              MARK_CLASSES,
              NOT_IN_PRODUCTION_CLASSES,
              "hover:bg-amber-100 dark:hover:bg-amber-900/40",
            )}
            onClick={() => onShowVersions()}
          >
            <Trans>Not in production</Trans>
          </button>
        ) : (
          <span className={cn(MARK_CLASSES, NOT_IN_PRODUCTION_CLASSES)}>
            <Trans>Not in production</Trans>
          </span>
        )}
        <p className="min-w-0 flex-1 truncate text-muted-foreground" title={explanation}>
          {explanation}
        </p>
      </div>
    )
  }
  const { revision, name, description } = production
  const explanation = t`The app, the embed and the public API start new conversations with this version.`
  const mark = (
    <>
      <VersionStatusMark status="production" />
      <span className="shrink-0">
        <Trans>In production</Trans>
      </span>
      <span className="shrink-0 font-bold">v{revision}</span>
      {name ? <span className="min-w-0 truncate">{name}</span> : null}
      {/* The description shows where the band has room for it: the history holds it in full. */}
      {description ? (
        <span className="hidden min-w-0 truncate font-normal opacity-80 md:inline">
          {description}
        </span>
      ) : null}
    </>
  )
  return (
    <div className="flex min-w-0 items-center gap-3 text-xs">
      {onShowVersions ? (
        <Tooltip>
          <TooltipTrigger
            render={
              <button
                type="button"
                aria-haspopup="dialog"
                className={cn(
                  MARK_CLASSES,
                  VERSION_BADGE_CLASSES.production,
                  VERSION_HOVER_CLASSES.production,
                )}
                onClick={() => onShowVersions(revision)}
              />
            }
          >
            {mark}
          </TooltipTrigger>
          <TooltipContent className="max-w-xs text-balance">
            <Trans>Open the version history to change the version in production</Trans>
          </TooltipContent>
        </Tooltip>
      ) : (
        <span className={cn(MARK_CLASSES, VERSION_BADGE_CLASSES.production)}>{mark}</span>
      )}
      <p className="min-w-0 flex-1 truncate text-muted-foreground" title={explanation}>
        {explanation}
      </p>
    </div>
  )
}
