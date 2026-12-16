import { Button } from "@bayes-platform/app-ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@bayes-platform/app-ui/components/dropdown-menu"
import { Trans, useLingui } from "@lingui/react/macro"
import { ChevronDownIcon, CircleCheckIcon } from "lucide-react"
import { useRef } from "react"
import { RECORD_STATUS_LABELS, RECORD_STATUS_ORDER, type RecordStatus } from "@/lib/record-status"

export type SetRecordsStatusMenuProps = {
  disabled: boolean
  onSetStatus: (status: RecordStatus) => void
  /** Where the focus goes once a status is chosen: the menu's button turns off. */
  focusAfterStatus: () => HTMLElement | null
}

/** Gives the records picked in the table one status, whatever the status each of them has. */
export function SetRecordsStatusMenu({
  disabled,
  onSetStatus,
  focusAfterStatus,
}: SetRecordsStatusMenuProps) {
  const { i18n } = useLingui()
  const isStatusChosen = useRef(false)
  return (
    <DropdownMenu
      onOpenChange={(isOpen) => {
        if (isOpen) isStatusChosen.current = false
      }}
    >
      <DropdownMenuTrigger disabled={disabled} render={<Button variant="outline" size="sm" />}>
        <CircleCheckIcon data-icon="inline-start" aria-hidden />
        <Trans comment="Opens the list of the statuses the selected records can get">
          Set status
        </Trans>
        <ChevronDownIcon data-icon="inline-end" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-auto min-w-(--anchor-width)"
        finalFocus={() => (isStatusChosen.current ? focusAfterStatus() : true)}
      >
        {RECORD_STATUS_ORDER.map((status) => (
          <DropdownMenuItem
            key={status}
            onClick={() => {
              isStatusChosen.current = true
              onSetStatus(status)
            }}
          >
            {i18n._(RECORD_STATUS_LABELS[status])}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
