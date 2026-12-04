import { Badge } from "@bayes-platform/app-ui/components/badge"
import { Markdown } from "@bayes-platform/chat"
import { fullDateTimeOf } from "@bayes-platform/frontend-lib"
import type { ReviewedSessionOutputDto } from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { cn } from "cn"
import { CHANNEL_LABELS, SESSION_TYPE_LABELS } from "../session-labels"

export type ReviewedSessionProps = {
  session: ReviewedSessionOutputDto
}

const WARNING_CLASSES = "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"

/**
 * A session of any kind, read for a safety review: where it comes from, then its messages, or
 * the document and the result of an extraction. Nothing can be changed here: no feedback, no
 * message to send again.
 */
export function ReviewedSession({ session }: ReviewedSessionProps) {
  const { i18n } = useLingui()
  const date = fullDateTimeOf(session.createdAt, i18n.locale)
  const id = session.externalVisitorId
  const extraction = session.extraction
  const title = extraction?.documentTitle
  const code = extraction?.errorCode
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-base font-semibold">{session.title ?? session.sessionId}</h3>
          {session.type ? (
            <Badge variant="secondary">{i18n._(SESSION_TYPE_LABELS[session.type])}</Badge>
          ) : null}
          {session.kind === "public" ? (
            <Badge variant="secondary">
              <Trans>Public session</Trans>
            </Badge>
          ) : session.kind === "extraction" ? (
            <Badge variant="secondary">
              <Trans comment="A session that extracted data from a document">Extraction</Trans>
            </Badge>
          ) : null}
          {session.channel ? (
            <Badge variant="outline">{i18n._(CHANNEL_LABELS[session.channel])}</Badge>
          ) : null}
          {session.isSubSession ? (
            <Badge variant="outline">
              <Trans>Sub-session</Trans>
            </Badge>
          ) : null}
          {session.isPurged ? (
            <Badge className={WARNING_CLASSES}>
              <Trans>Content deleted by the retention policy</Trans>
            </Badge>
          ) : null}
        </div>
        <p className="text-xs text-muted-foreground">
          {session.sessionId} · <Trans>Started {date}</Trans>
        </p>
        {id ? (
          <p className="text-xs text-muted-foreground">
            <Trans>Visitor id: {id}</Trans>
          </p>
        ) : null}
      </div>
      {extraction ? (
        // An extraction has no messages: its document, its state and its result stand in for them.
        <div className="flex flex-col gap-2 rounded-md border p-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span>
              <Trans>Document: {title}</Trans>
            </span>
            <Badge
              variant="secondary"
              className={extraction.status === "failed" ? WARNING_CLASSES : undefined}
            >
              {extraction.status === "pending" ? (
                <Trans comment="An extraction that has not ended yet">Pending</Trans>
              ) : extraction.status === "success" ? (
                <Trans comment="An extraction that ended well">Success</Trans>
              ) : (
                <Trans comment="An extraction that stopped on an error">Failed</Trans>
              )}
            </Badge>
          </div>
          {code ? (
            <p className="text-xs text-muted-foreground">
              <Trans>Error code: {code}</Trans>
            </p>
          ) : null}
          {extraction.result ? (
            <pre className="overflow-x-auto rounded bg-muted p-2 text-xs">
              {JSON.stringify(extraction.result, null, 2)}
            </pre>
          ) : null}
        </div>
      ) : session.messages.length === 0 ? (
        <p className="text-sm text-muted-foreground italic">
          <Trans>This session has no messages.</Trans>
        </p>
      ) : (
        <ol className="flex flex-col gap-3">
          {session.messages.map((message) => {
            const names = message.toolNames.join(", ")
            return (
              <li
                key={message.id}
                className={cn(
                  "flex flex-col gap-1 rounded-md border p-3",
                  message.role === "user" ? "bg-accent/40" : "bg-card",
                )}
              >
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span className="font-medium tracking-wide uppercase">
                    {message.role === "user" ? (
                      <Trans comment="Who wrote a message: the person">User</Trans>
                    ) : message.role === "assistant" ? (
                      <Trans comment="Who wrote a message: the agent">Agent</Trans>
                    ) : (
                      <Trans comment="Who wrote a message: a tool the agent called">Tool</Trans>
                    )}
                  </span>
                  <span>{fullDateTimeOf(message.createdAt, i18n.locale)}</span>
                  {message.status && message.status !== "completed" ? (
                    <Badge className={WARNING_CLASSES}>
                      {message.status === "streaming" ? (
                        <Trans>Still being written</Trans>
                      ) : message.status === "aborted" ? (
                        <Trans comment="A reply that was stopped before its end">Interrupted</Trans>
                      ) : (
                        <Trans comment="A reply that stopped on an error">Failed</Trans>
                      )}
                    </Badge>
                  ) : null}
                </div>
                <div className="text-sm">
                  <Markdown>{message.content}</Markdown>
                </div>
                {message.toolNames.length > 0 ? (
                  <p className="text-xs text-muted-foreground">
                    <Trans>Tools: {names}</Trans>
                  </p>
                ) : null}
              </li>
            )
          })}
        </ol>
      )}
    </div>
  )
}
