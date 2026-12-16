import { Button } from "@bayes-platform/app-ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@bayes-platform/app-ui/components/dropdown-menu"
import type { MessageDescriptor } from "@lingui/core"
import { msg } from "@lingui/core/macro"
import { Trans, useLingui } from "@lingui/react/macro"
import {
  CircleAlertIcon,
  CircleCheckIcon,
  CircleDashedIcon,
  EllipsisIcon,
  type LucideIcon,
  PencilIcon,
  Trash2Icon,
} from "lucide-react"
import { RECORD_STATUS_ORDER, type RecordStatus } from "@/lib/record-status"

export type RecordActionsMenuProps = {
  /** Names the button for `useRecordFocus`, which gives it the focus. */
  recordId: string
  /** The status of the record, which the menu does not offer. */
  status: RecordStatus
  isStatusPending: boolean
  onSetStatus: (status: RecordStatus) => void
  onEdit: () => void
  onDelete: () => void
}

const STATUS_ACTIONS = {
  draft: {
    icon: CircleDashedIcon,
    label: msg({ message: "Mark as draft", comment: "Sets the status of a record of a dataset" }),
  },
  needs_changes: {
    icon: CircleAlertIcon,
    label: msg({
      message: "Mark as needing changes",
      comment: "Sets the status of a record of a dataset",
    }),
  },
  validated: {
    icon: CircleCheckIcon,
    label: msg({
      message: "Mark as validated",
      comment: "Sets the status of a record of a dataset",
    }),
  },
} satisfies Record<RecordStatus, { icon: LucideIcon; label: MessageDescriptor }>

/** What a person can do with one record: give it another status, change it or delete it. */
export function RecordActionsMenu({
  recordId,
  status,
  isStatusPending,
  onSetStatus,
  onEdit,
  onDelete,
}: RecordActionsMenuProps) {
  const { t, i18n } = useLingui()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            data-record-actions={recordId}
            aria-label={t`More actions on the record`}
          />
        }
      >
        <EllipsisIcon aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto">
        {RECORD_STATUS_ORDER.filter((choice) => choice !== status).map((choice) => {
          const { icon: Icon, label } = STATUS_ACTIONS[choice]
          return (
            <DropdownMenuItem
              key={choice}
              disabled={isStatusPending}
              onClick={() => onSetStatus(choice)}
            >
              <Icon aria-hidden />
              {i18n._(label)}
            </DropdownMenuItem>
          )
        })}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onEdit}>
          <PencilIcon aria-hidden />
          <Trans comment="Changes a record of a dataset">Edit</Trans>
        </DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onClick={onDelete}>
          <Trash2Icon aria-hidden />
          <Trans comment="Deletes a record of a dataset">Delete</Trans>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
