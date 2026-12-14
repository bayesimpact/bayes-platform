import { RelativeTime } from "@bayes-platform/app-ui/compositions/RelativeTime"
import { useLingui } from "@lingui/react/macro"
import type { ReactNode } from "react"
import { TraceLink } from "@/components/shared/TraceLink"
import type { FileKind } from "../extraction-files"
import { FileKindIcon } from "./FileKindIcon"

export type RunHeaderProps = {
  fileKind: FileKind
  title: string
  /** Where the run stands, as its badge says. */
  status: ReactNode
  createdAt: number
  /** How long the run took, once it ended. */
  duration?: ReactNode
  /** The revision of the agent's settings the run used. */
  revision: number
  /** The trace of the run, for a person who may read the traces. */
  traceUrl?: string
  now: number
}

/**
 * The heading of an extraction's page: its file, where it stands, when it ran, how long, and
 * the version of the agent's settings it ran with.
 */
export function RunHeader({
  fileKind,
  title,
  status,
  createdAt,
  duration,
  revision,
  traceUrl,
  now,
}: RunHeaderProps) {
  const { t } = useLingui()
  return (
    <header className="flex min-w-0 items-center gap-3">
      <FileKindIcon kind={fileKind} variant="tile" />
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="truncate text-xl font-semibold tracking-tight" title={title}>
          {title}
        </h1>
        <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-muted-foreground">
          {status}
          <span aria-hidden>·</span>
          <RelativeTime moment={createdAt} now={now} />
          {duration ? (
            <>
              <span aria-hidden>·</span>
              <span>{duration}</span>
            </>
          ) : null}
          <span aria-hidden>·</span>
          <span title={t`Settings version the extraction ran with`}>{t`v${revision}`}</span>
          <TraceLink traceUrl={traceUrl} />
        </p>
      </div>
    </header>
  )
}
