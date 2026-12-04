import { Badge } from "@bayes-platform/app-ui/components/badge"
import { Tooltip, TooltipContent, TooltipTrigger } from "@bayes-platform/app-ui/components/tooltip"
import type { AgentVersionOutputDto } from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { cn } from "cn"
import { VersionStatusMark } from "@/components/shared/VersionStatusMark"
import {
  VERSION_BADGE_CLASSES,
  VERSION_HOVER_CLASSES,
  type VersionStatus,
} from "@/lib/version-status"

export type ReplyVersionProps = {
  /** The settings revision that wrote the reply. */
  revision: number
  /** Where that version stands today: the draft, the version in production, or another. */
  status: VersionStatus
  /** The version as the agent lists it today, or `undefined` for one no longer listed. */
  version: Pick<AgentVersionOutputDto, "name" | "updatedAt"> | undefined
  /** Shows the history of the versions, on this one; `null` for a version no longer listed. */
  onShow: (() => void) | null
}

/**
 * The version of the agent's settings that wrote a reply, under the reply: what tells two
 * replies of one conversation apart once the person changed version between them. It takes the
 * colour of the version, with its dot: amber for the draft, green for production. A click opens
 * the history of the versions on it, and resting on it names the version, as in the Studio of
 * apps/web.
 */
export function ReplyVersion({ revision, status, version, onShow }: ReplyVersionProps) {
  const { t, i18n } = useLingui()
  // The number alone: the dot's colour says where the version stands.
  const label = t`v${revision}`
  const name = version?.name?.trim()
  const savedAt = version
    ? new Intl.DateTimeFormat(i18n.locale, { dateStyle: "medium", timeStyle: "short" }).format(
        version.updatedAt,
      )
    : null
  return (
    <p className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
      <Tooltip>
        <TooltipTrigger
          render={
            <Badge
              variant="outline"
              className={cn(
                VERSION_BADGE_CLASSES[status],
                onShow && cn("cursor-pointer", VERSION_HOVER_CLASSES[status]),
              )}
              aria-label={t`Answered with version ${revision}`}
              render={onShow ? <button type="button" onClick={onShow} /> : undefined}
            />
          }
        >
          <VersionStatusMark status={status} />
          {label}
        </TooltipTrigger>
        <TooltipContent className="flex flex-col gap-0.5">
          <span>
            <Trans>Answered with version {revision}</Trans>
          </span>
          {name ? <span className="font-medium">{name}</span> : null}
          {savedAt ? <span>{savedAt}</span> : null}
        </TooltipContent>
      </Tooltip>
    </p>
  )
}
