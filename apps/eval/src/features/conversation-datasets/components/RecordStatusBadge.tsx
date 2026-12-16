import { Badge } from "@bayes-platform/app-ui/components/badge"
import { useLingui } from "@lingui/react/macro"
import { RECORD_STATUS_LABELS, type RecordStatus } from "@/lib/record-status"
import { SUCCESS_BADGE_CLASSES } from "@/lib/success-classes"

export type RecordStatusBadgeProps = {
  status: RecordStatus
}

/** The greens of what is right, the ambers of what waits for a correction, and a plain outline. */
const CLASSES = {
  draft: "text-muted-foreground",
  needs_changes: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  validated: SUCCESS_BADGE_CLASSES,
} satisfies Record<RecordStatus, string>

/** Where the review of a record stands. */
export function RecordStatusBadge({ status }: RecordStatusBadgeProps) {
  const { i18n } = useLingui()
  return (
    <Badge variant={status === "draft" ? "outline" : "secondary"} className={CLASSES[status]}>
      {i18n._(RECORD_STATUS_LABELS[status])}
    </Badge>
  )
}
