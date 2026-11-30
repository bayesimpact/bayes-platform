import { Button } from "@bayes-platform/app-ui/components/button"
import { Checkbox } from "@bayes-platform/app-ui/components/checkbox"
import { Field, FieldError, FieldLabel } from "@bayes-platform/app-ui/components/field"
import { Input } from "@bayes-platform/app-ui/components/input"
import { Textarea } from "@bayes-platform/app-ui/components/textarea"
import {
  type SubAgentInputDto,
  type SubAgentModeDto,
  subAgentInputSchema,
} from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { Trash2Icon } from "lucide-react"
import { useId } from "react"
import { ChoiceMenu } from "./ChoiceMenu"

export type SubAgentCardProps = {
  subAgent: SubAgentInputDto
  /** The name of the agent it calls, or `null` once that agent is gone. */
  agentName: string | null
  isDisabled: boolean
  onChange: (subAgent: SubAgentInputDto) => void
  onRemove: () => void
}

/** One sub-agent an agent can call: its tool's name, what it is for, how it is used. */
export function SubAgentCard({
  subAgent,
  agentName,
  isDisabled,
  onChange,
  onRemove,
}: SubAgentCardProps) {
  const { t } = useLingui()
  const id = useId()
  const name = agentName ?? t`Missing agent`
  const hasValidToolName = subAgentInputSchema.shape.toolName.safeParse(subAgent.toolName).success
  const modes: { value: SubAgentModeDto; label: string }[] = [
    { value: "relay", label: t`Consulted` },
    { value: "handoff", label: t`Takes over` },
  ]
  return (
    <li className="flex flex-col gap-3 rounded-lg border p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 truncate text-sm font-medium">{name}</span>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={t`Remove ${name}`}
          disabled={isDisabled}
          onClick={onRemove}
        >
          <Trash2Icon aria-hidden />
        </Button>
      </div>
      <Field data-invalid={!hasValidToolName}>
        <FieldLabel htmlFor={`${id}-tool`}>
          <Trans>Tool name</Trans>
        </FieldLabel>
        <Input
          id={`${id}-tool`}
          value={subAgent.toolName}
          disabled={isDisabled}
          aria-invalid={!hasValidToolName}
          onChange={(event) => onChange({ ...subAgent, toolName: event.target.value })}
        />
        {hasValidToolName ? null : (
          <FieldError>
            <Trans>Letters, digits, dashes and underscores only, 64 at most.</Trans>
          </FieldError>
        )}
      </Field>
      <Field>
        <FieldLabel htmlFor={`${id}-description`}>
          <Trans>Tool description</Trans>
        </FieldLabel>
        <Textarea
          id={`${id}-description`}
          rows={2}
          value={subAgent.description}
          disabled={isDisabled}
          onChange={(event) => onChange({ ...subAgent, description: event.target.value })}
        />
      </Field>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ChoiceMenu
          label={t`Mode`}
          value={subAgent.mode}
          options={modes}
          isDisabled={isDisabled}
          onChange={(mode) => onChange({ ...subAgent, mode })}
        />
        <Field orientation="horizontal" className="w-auto">
          <Checkbox
            id={`${id}-enabled`}
            checked={subAgent.enabled}
            disabled={isDisabled}
            onCheckedChange={(isChecked) => onChange({ ...subAgent, enabled: isChecked === true })}
          />
          <FieldLabel htmlFor={`${id}-enabled`} className="font-normal">
            <Trans comment="A sub-agent the agent may call">Enabled</Trans>
          </FieldLabel>
        </Field>
      </div>
    </li>
  )
}
