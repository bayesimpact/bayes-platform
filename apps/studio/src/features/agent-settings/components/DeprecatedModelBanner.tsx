import type { AgentParamsDto } from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { useQuery } from "@tanstack/react-query"
import { TriangleAlertIcon } from "lucide-react"
import { agentVersionsQueryOptions } from "@/features/conversation"
import { agentModelsQueryOptions } from "../api/queries"
import { modelEntryOf } from "../model-choices"

export type DeprecatedModelBannerProps = {
  agent: AgentParamsDto
}

/**
 * Warns that the model of the agent's settings is being retired, or was, as the Studio of
 * apps/web does above every page of the agent. It cannot be dismissed: moving to another model
 * is required, not advised. It shows nothing while the model is supported, or not known yet.
 */
export function DeprecatedModelBanner({ agent }: DeprecatedModelBannerProps) {
  const { i18n } = useLingui()
  // useQuery: optional data: the warning shows once both are known, and holds no page back.
  const { data: versions } = useQuery(agentVersionsQueryOptions(agent))
  const { data: catalog } = useQuery(agentModelsQueryOptions(agent))
  // The settings the person edits and the playground runs first: the draft, else the newest.
  const [edited] = versions ?? []
  if (!edited || !catalog || edited.customModelId) return null
  const entry = modelEntryOf(catalog, edited.model)
  if (!entry?.deprecation) return null
  const model = edited.model
  const replacement = entry.deprecation.recommendedReplacement
  // Midnight of the person's day: the bare day would parse as UTC, a day early west of it.
  const date = new Intl.DateTimeFormat(i18n.locale, { dateStyle: "long" }).format(
    new Date(`${entry.deprecation.deprecatedOn}T00:00:00`),
  )
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-lg border border-orange-200 bg-orange-50/50 px-4 py-3 text-sm text-destructive dark:border-orange-900 dark:bg-orange-950/30"
    >
      <TriangleAlertIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
      <div className="flex flex-col gap-1">
        <p className="font-semibold">
          {entry.isAvailable ? (
            <Trans>
              ACTION REQUIRED: {model} is being retired on {date}
            </Trans>
          ) : (
            <Trans>
              ACTION REQUIRED: {model} was retired on {date}
            </Trans>
          )}
        </p>
        <p className="text-foreground">
          {entry.isAvailable ? (
            <Trans>
              Update this agent to {replacement} and re-test it before that date. After it, runs on{" "}
              {model} will start failing.
            </Trans>
          ) : (
            <Trans>
              Runs on {model} now fail. Update this agent to {replacement} and re-test it.
            </Trans>
          )}
        </p>
      </div>
    </div>
  )
}
