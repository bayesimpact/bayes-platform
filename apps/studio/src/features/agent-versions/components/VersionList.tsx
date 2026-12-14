import { RelativeTime } from "@bayes-platform/app-ui/compositions/RelativeTime"
import { RELATIVE_TIME_INTERVAL_IN_MILLISECONDS, useNow } from "@bayes-platform/frontend-lib"
import type { AgentVersionOutputDto } from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import { cn } from "cn"
import { versionStatusOf } from "@/lib/version-status"
import { VersionStatusBadge } from "./VersionStatusBadge"

export type VersionListProps = {
  /** The draft first, then the saved versions, newest first. */
  versions: AgentVersionOutputDto[]
  /** The revision the right pane shows. */
  shownRevision: number
  onShow: (revision: number) => void
}

/**
 * The left pane of the history: every version of the agent's settings, each with where it
 * stands, the name and the description its author gave it, and when it last changed.
 */
export function VersionList({ versions, shownRevision, onShow }: VersionListProps) {
  const now = useNow(RELATIVE_TIME_INTERVAL_IN_MILLISECONDS, true)
  return (
    <ol className="flex max-h-56 shrink-0 flex-col overflow-y-auto border-b md:max-h-none md:w-72 md:border-r md:border-b-0">
      {versions.map((version) => {
        const isShown = version.revision === shownRevision
        const revision = version.revision
        const name = version.name?.trim()
        const description = version.description?.trim()
        return (
          <li key={version.id} className="border-b">
            <button
              type="button"
              aria-current={isShown ? "true" : undefined}
              onClick={() => onShow(version.revision)}
              className={cn(
                "flex w-full flex-col gap-1 px-4 py-3 text-left outline-none hover:bg-muted/50 focus-visible:bg-muted",
                isShown && "bg-muted hover:bg-muted",
              )}
            >
              <span className="flex items-center justify-between gap-2 text-sm font-medium">
                <Trans comment="A version of an agent's settings, by its number">
                  Version {revision}
                </Trans>
                <VersionStatusBadge status={versionStatusOf(version)} />
              </span>
              {name ? <span className="line-clamp-2 text-sm">{name}</span> : null}
              {description ? (
                <span className="line-clamp-3 text-xs text-muted-foreground">{description}</span>
              ) : null}
              <RelativeTime moment={version.updatedAt} now={now} className="text-xs" />
            </button>
          </li>
        )
      })}
    </ol>
  )
}
