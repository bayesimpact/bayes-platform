import { Badge } from "@bayes-platform/app-ui/components/badge"
import type { I18n } from "@lingui/core"
import { msg } from "@lingui/core/macro"
import { Trans } from "@lingui/react/macro"
import type { ColumnDef } from "@tanstack/react-table"
import { cn } from "cn"
import type { ReactNode } from "react"
import { SUCCESS_BADGE_CLASSES } from "@/lib/success-classes"

/**
 * The column of the records of a series that names each one: a button that opens it, in a sheet,
 * as the row does.
 */
export function recordColumnOf<TRow extends { key: string }>({
  header,
  labelOf,
  className,
  onOpen,
  i18n,
}: {
  header: () => ReactNode
  /** What names a record in its row. */
  labelOf: (row: TRow) => string
  /** How wide the name of a record shows, and on how many lines. */
  className: string
  onOpen: (key: string) => void
  i18n: I18n
}): ColumnDef<TRow> {
  return {
    id: "record",
    header,
    cell: ({ row }) => {
      const label = labelOf(row.original)
      return (
        <button
          type="button"
          aria-label={i18n._(msg`Open the record: ${label}`)}
          title={label}
          // The row opens the record on a click: the button's own click would open it twice.
          onClick={(event) => {
            event.stopPropagation()
            onOpen(row.original.key)
          }}
          className={cn(
            "cursor-pointer rounded-sm text-left font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
            className,
          )}
        >
          {label}
        </button>
      )
    },
  }
}

/** The last column of the records of a series: a badge on a record that is stable. */
export function stableColumnOf<TRow extends { isStable: boolean | null }>(): ColumnDef<TRow> {
  return {
    id: "stable",
    header: () => (
      <Trans comment="Whether a record got the same result in every run of a series">
        Stability
      </Trans>
    ),
    cell: ({ row }) =>
      row.original.isStable ? (
        <Badge variant="secondary" className={SUCCESS_BADGE_CLASSES}>
          <Trans comment="A record that got the same result in every run of a series">Stable</Trans>
        </Badge>
      ) : null,
  }
}
