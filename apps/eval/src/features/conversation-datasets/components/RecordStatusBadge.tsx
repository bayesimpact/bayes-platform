import { Badge } from "@bayes-platform/app-ui/components/badge"
import { useLingui } from "@lingui/react/macro"
import { RECORD_STATUS_LABELS, type RecordStatus } from "@/lib/record-status"
import { SUCCESS_BADGE_CLASSES } from "@/lib/success-classes"
import { WARNING_BADGE_CLASSES } from "@/lib/warning-classes"

export type RecordStatusBadgeProps = {
  status: RecordStatus
}

const VARIANTS = {
  draft: "outline",
  needs_changes: "secondary",
  validated: "secondary",
} as const satisfies Record<RecordStatus, "outline" | "secondary">

/** The greens of what is right, the ambers of what waits for a correction, and a plain outline. */
const CLASSES = {
  draft: "text-muted-foreground",
  needs_changes: WARNING_BADGE_CLASSES,
  validated: SUCCESS_BADGE_CLASSES,
} satisfies Record<RecordStatus, string>

/** Where the review of a record stands. */
export function RecordStatusBadge({ status }: RecordStatusBadgeProps) {
  const { i18n } = useLingui()
  return (
    <Badge variant={VARIANTS[status]} className={CLASSES[status]}>
      {i18n._(RECORD_STATUS_LABELS[status])}
    </Badge>
  )
}
