import { Badge } from "@bayes-platform/app-ui/components/badge"
import { Trans } from "@lingui/react/macro"
import { BrainIcon, ZapIcon } from "lucide-react"
import type { ModelTag } from "../model-choices"

export type ModelTagBadgeProps = {
  tag: ModelTag
  /** Who runs the self-hosted models, when the platform says. */
  selfHostedBy: string | null
}

/**
 * What a line of the model list says beside the model's name, in the colours of the Studio of
 * apps/web: green for the recommended model, amber for one served outside the EU.
 */
export function ModelTagBadge({ tag, selfHostedBy }: ModelTagBadgeProps) {
  switch (tag) {
    case "recommended":
      return (
        <Badge className="bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300">
          <Trans comment="The model a new agent starts on">Recommended</Trans>
        </Badge>
      )
    case "outsideEu":
      return (
        <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
          <Trans comment="A model served from outside the European Union">Outside the EU</Trans>
        </Badge>
      )
    case "selfHosted":
      return (
        <Badge variant="secondary">
          {selfHostedBy ? (
            <Trans>Self-hosted by {selfHostedBy}</Trans>
          ) : (
            <Trans comment="A model that runs on a server of the operator">Self-hosted</Trans>
          )}
        </Badge>
      )
    case "priority":
      return (
        <Badge variant="outline">
          <ZapIcon aria-hidden />
          <Trans comment="The model the agent calls on its provider's priority tier">
            Priority
          </Trans>
        </Badge>
      )
    case "reasoning":
      return (
        <Badge variant="outline">
          <BrainIcon aria-hidden />
          <Trans>Adjustable reasoning</Trans>
        </Badge>
      )
    default:
      return tag satisfies never
  }
}
