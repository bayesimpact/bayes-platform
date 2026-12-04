import { Badge } from "@bayes-platform/app-ui/components/badge"
import { Trans, useLingui } from "@lingui/react/macro"
import type { ModelOption } from "../model-choices"
import { ModelTagBadge } from "./ModelTagBadge"

export type ModelLineProps = {
  option: ModelOption
  /** Who runs the self-hosted models, when the platform says. */
  selfHostedBy: string | null
}

/**
 * A line of the model list: the readable name over the technical id, then what matters to pick
 * the model. A retiring model says the day, and the model to move to on hover.
 */
export function ModelLine({ option, selfHostedBy }: ModelLineProps) {
  const { i18n } = useLingui()
  const retirement = option.retirement
  // Midnight of the person's day: the bare day would parse as UTC, a day early west of it.
  const date = retirement
    ? new Intl.DateTimeFormat(i18n.locale, { month: "short", day: "numeric" }).format(
        new Date(`${retirement.day}T00:00:00`),
      )
    : null
  return (
    <span className="flex w-full items-center justify-between gap-4">
      <span className="flex min-w-0 flex-col">
        <span className="font-medium">{option.name}</span>
        <span className="truncate text-xs text-muted-foreground">{option.modelId}</span>
      </span>
      <span className="flex shrink-0 flex-wrap justify-end gap-1">
        {retirement ? (
          <Badge
            className="bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
            title={`→ ${retirement.replacement}`}
          >
            {retirement.isPast ? (
              <Trans>Retired on {date}</Trans>
            ) : (
              <Trans>Retires on {date}</Trans>
            )}
          </Badge>
        ) : null}
        {option.tags.map((tag) => (
          <ModelTagBadge key={tag} tag={tag} selfHostedBy={selfHostedBy} />
        ))}
      </span>
    </span>
  )
}
