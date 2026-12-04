import { badgeVariants } from "@bayes-platform/app-ui/components/badge"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@bayes-platform/app-ui/components/empty"
import { Trans, useLingui } from "@lingui/react/macro"
import { cn } from "cn"
import { TextDiff } from "@/components/shared/TextDiff"
import type { VersionComparison } from "../version-comparison"
import {
  AGENT_VERSION_DIFF_FILE_NAMES,
  AGENT_VERSION_DIFF_LABELS,
  type AgentVersionDiffKey,
  agentVersionFieldText,
  changedAgentVersionFields,
} from "../version-diff"

/** The DOM id of a field's diff, which the line of changed fields leads to. */
const diffIdOf = (key: AgentVersionDiffKey) => `agent-version-diff-${key}`

export type VersionChangesProps = {
  pair: VersionComparison["pair"]
}

/**
 * What changed between two versions: the line that names every changed field and leads to it,
 * then the diff of each one. With nothing to compare, or nothing changed, it says so.
 */
export function VersionChanges({ pair }: VersionChangesProps) {
  const { i18n } = useLingui()
  if (!pair) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>
            <Trans>Only one version</Trans>
          </EmptyTitle>
          <EmptyDescription>
            <Trans>
              This agent has a single settings version, so there is nothing to compare yet.
            </Trans>
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }
  const { before, after } = pair
  const changedFields = changedAgentVersionFields(before, after, i18n)
  if (changedFields.length === 0) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>
            <Trans>No differences</Trans>
          </EmptyTitle>
          <EmptyDescription>
            <Trans>These two versions have identical settings.</Trans>
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }
  return (
    <>
      {/* A long diff hides the ones below it: this line names every changed field. */}
      <div className="flex flex-wrap items-center gap-2 border-b px-4 py-3 md:px-6">
        <span className="text-sm text-muted-foreground">
          <Trans>Changed fields:</Trans>
        </span>
        {changedFields.map((key) => (
          <a
            key={key}
            href={`#${diffIdOf(key)}`}
            className={cn(badgeVariants({ variant: "secondary" }), "hover:bg-secondary/80")}
          >
            {i18n._(AGENT_VERSION_DIFF_LABELS[key])}
          </a>
        ))}
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto p-4 md:p-6">
        {changedFields.map((key) => (
          <section key={key} id={diffIdOf(key)} className="flex scroll-mt-4 flex-col gap-2">
            <h4 className="font-semibold">{i18n._(AGENT_VERSION_DIFF_LABELS[key])}</h4>
            <TextDiff
              name={AGENT_VERSION_DIFF_FILE_NAMES[key]}
              before={agentVersionFieldText(before, key, i18n)}
              after={agentVersionFieldText(after, key, i18n)}
            />
          </section>
        ))}
      </div>
    </>
  )
}
