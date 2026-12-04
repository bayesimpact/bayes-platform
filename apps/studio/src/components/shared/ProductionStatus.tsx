import { Tooltip, TooltipContent, TooltipTrigger } from "@bayes-platform/app-ui/components/tooltip"
import { ExternalLink } from "@bayes-platform/app-ui/compositions/ExternalLink"
import { Trans } from "@lingui/react/macro"
import { cn } from "cn"
import { VERSION_BADGE_CLASSES, VERSION_HOVER_CLASSES } from "@/lib/version-status"
import { VersionStatusMark } from "./VersionStatusMark"

export type ProductionStatusProps = {
  /** The version every live channel runs, or `null` for an agent never saved. */
  production: { revision: number; name: string | null; description: string | null } | null
  /** The agent in the app its users talk to it in, which runs the version in production. */
  appUrl: string
  /**
   * Opens the history of the versions, on the one in production when there is one. None for a
   * person who may not change the agent: the mark then only says which version it is.
   */
  onShowVersions?: (revision?: number) => void
}

/**
 * The shape the mark shares, whether it is a button or not: the width of the sidebar, a line for
 * what it says, then one for the version's name and one for its description.
 */
const MARK_CLASSES =
  "flex w-full min-w-0 flex-col items-start gap-0.5 rounded-md border px-2 py-1.5 text-left font-medium"

/** The mark of an agent with no version in production: dashed, in the draft's amber. */
const NOT_IN_PRODUCTION_CLASSES =
  "border-dashed border-amber-400 text-amber-800 dark:border-amber-700 dark:text-amber-300"

/**
 * Which saved version every live channel runs with, in the sidebar of an agent's pages, as the
 * Studio of apps/web says it under the header of an agent's page: its number and its name, then
 * what being in production means. An agent never saved says that it is not in production, and
 * how to get there. For a person who may change the agent, the mark opens the history of the
 * versions, where the version in production is changed. The name and the description each take
 * a line of their own under the mark's first line; a long description stops after three lines,
 * and the history holds it in full. The app the line under the mark names opens the agent there,
 * in a new tab: it is an app of its own.
 */
export function ProductionStatus({ production, appUrl, onShowVersions }: ProductionStatusProps) {
  if (!production) {
    return (
      <div className="flex min-w-0 flex-col gap-1.5 text-xs">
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
        <p className="px-0.5 text-muted-foreground">
          <Trans>
            Save a version to make this agent available in the app, the embed and the public API.
          </Trans>
        </p>
      </div>
    )
  }
  const { revision, name, description } = production
  const mark = (
    <>
      <span className="flex min-w-0 items-center gap-1.5">
        <VersionStatusMark status="production" />
        <Trans>In production</Trans>
        <span className="font-bold">v{revision}</span>
      </span>
      {name ? <span className="max-w-full break-words">{name}</span> : null}
      {description ? (
        <span
          className="line-clamp-3 max-w-full font-normal break-words opacity-80"
          title={description}
        >
          {description}
        </span>
      ) : null}
    </>
  )
  return (
    <div className="flex min-w-0 flex-col gap-1.5 text-xs">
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
          <TooltipContent side="right" className="max-w-xs text-balance">
            <Trans>Open the version history to change the version in production</Trans>
          </TooltipContent>
        </Tooltip>
      ) : (
        <span className={cn(MARK_CLASSES, VERSION_BADGE_CLASSES.production)}>{mark}</span>
      )}
      <p className="px-0.5 text-muted-foreground">
        <Trans>
          The{" "}
          <ExternalLink
            href={appUrl}
            className="inline-flex items-center gap-0.5 underline underline-offset-2 hover:text-foreground"
          >
            app
          </ExternalLink>
          , the embed and the public API start new conversations with this version.
        </Trans>
      </p>
    </div>
  )
}
