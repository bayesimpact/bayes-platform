import { Plural, Trans, useLingui } from "@lingui/react/macro"
import { InfoIcon, TriangleAlertIcon } from "lucide-react"
import { EMPTY_SESSION_WARNING_RATIO } from "../analytics"

export type EmptySessionsNoticeProps = {
  /** The sessions with at least one message of their user, over the period. */
  conversationTotal: number
  /** The sessions opened over the period without any message of their user. */
  emptySessionTotal: number
}

/**
 * A session without a message of its user is not counted as a conversation. This says how many
 * were left out, so that a website that opens a session each time a page loads shows: a note,
 * or a warning once they are half of the sessions.
 */
export function EmptySessionsNotice({
  conversationTotal,
  emptySessionTotal,
}: EmptySessionsNoticeProps) {
  const { i18n } = useLingui()
  if (emptySessionTotal === 0) return null
  const sessionTotal = conversationTotal + emptySessionTotal
  const emptyRatio = emptySessionTotal / sessionTotal
  const emptyCount = i18n.number(emptySessionTotal)
  const sessionCount = i18n.number(sessionTotal)
  const share = i18n.number(emptyRatio, { style: "percent", maximumFractionDigits: 0 })
  if (emptyRatio >= EMPTY_SESSION_WARNING_RATIO) {
    return (
      <div
        role="alert"
        className="flex gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
      >
        <TriangleAlertIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
        <div className="flex flex-col gap-1">
          <p className="font-medium">
            <Trans>Most sessions have no question</Trans>
          </p>
          <p>
            <Trans>
              {emptyCount} of {sessionCount} sessions ({share}) were opened without a user message.
              They are not counted as conversations. This often happens when an integration creates
              the session when the page loads, not on the first message.
            </Trans>
          </p>
        </div>
      </div>
    )
  }
  return (
    <p className="flex items-center gap-2 text-sm text-muted-foreground">
      <InfoIcon aria-hidden className="size-4 shrink-0" />
      <span>
        <Plural
          value={emptySessionTotal}
          one={`${emptyCount} session opened without a question is not counted (${share} of ${sessionCount} sessions).`}
          other={`${emptyCount} sessions opened without a question are not counted (${share} of ${sessionCount} sessions).`}
        />
      </span>
    </p>
  )
}
