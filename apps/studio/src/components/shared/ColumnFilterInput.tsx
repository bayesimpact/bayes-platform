import { Input } from "@bayes-platform/app-ui/components/input"
import { useLingui } from "@lingui/react/macro"
import type { Column } from "@tanstack/react-table"
import { SearchIcon } from "lucide-react"
import { useEffect, useRef, useState } from "react"

/** How long the person must pause before the table filters on what they typed. */
const FILTER_DELAY_IN_MILLISECONDS = 400

export type ColumnFilterInputProps<TData> = {
  column: Column<TData, unknown>
  /** The column as the person reads it, which names the field. */
  label: string
}

/**
 * The field under a column's header that keeps the rows whose value holds its text. The table
 * filters once the person pauses, so a page is not read again at every letter. The text follows
 * the filter the table holds when it changes from elsewhere, such as a step back in the browser,
 * unless the person is typing.
 */
export function ColumnFilterInput<TData>({ column, label }: ColumnFilterInputProps<TData>) {
  const { t } = useLingui()
  const filterValue = column.getFilterValue()
  const filterText = typeof filterValue === "string" ? filterValue : ""
  const [text, setText] = useState(filterText)
  // The filter last seen, to tell a change of it from a render, and whether a pause runs.
  const [seenFilterText, setSeenFilterText] = useState(filterText)
  const [isWaiting, setIsWaiting] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  if (filterText !== seenFilterText) {
    setSeenFilterText(filterText)
    // The filter the person's own pause set differs from their text by its spaces alone.
    if (!isWaiting && filterText !== text.trim()) setText(filterText)
  }

  // The pause is a timer, which stops with the field.
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )

  return (
    <div className="relative">
      <SearchIcon
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-2 size-3 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        type="search"
        value={text}
        aria-label={t`Filter ${label}`}
        placeholder={t({ message: "Filter", comment: "The field under a column's header" })}
        className="h-7 min-w-24 pl-6 text-xs font-normal"
        onChange={(event) => {
          const next = event.target.value
          setText(next)
          setIsWaiting(true)
          if (timer.current) clearTimeout(timer.current)
          timer.current = setTimeout(() => {
            setIsWaiting(false)
            column.setFilterValue(next.trim() === "" ? undefined : next.trim())
          }, FILTER_DELAY_IN_MILLISECONDS)
        }}
      />
    </div>
  )
}
