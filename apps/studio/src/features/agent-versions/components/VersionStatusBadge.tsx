import { Badge } from "@bayes-platform/app-ui/components/badge"
import { Trans } from "@lingui/react/macro"
import { VersionStatusMark } from "@/components/shared/VersionStatusMark"
import { VERSION_BADGE_CLASSES, type VersionStatus } from "@/lib/version-status"

export type VersionStatusBadgeProps = {
  status: VersionStatus
}

/** Where a version stands, in its colour: the draft, or the version in production. */
export function VersionStatusBadge({ status }: VersionStatusBadgeProps) {
  if (status === "saved") return null
  return (
    <Badge variant="outline" className={VERSION_BADGE_CLASSES[status]}>
      <VersionStatusMark status={status} />
      {status === "draft" ? (
        <Trans comment="A settings version not saved yet">Draft</Trans>
      ) : (
        <Trans>In production</Trans>
      )}
    </Badge>
  )
}
