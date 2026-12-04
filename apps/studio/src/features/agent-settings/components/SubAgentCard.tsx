import { Badge } from "@bayes-platform/app-ui/components/badge"
import { Button } from "@bayes-platform/app-ui/components/button"
import { Field, FieldError, FieldLabel } from "@bayes-platform/app-ui/components/field"
import { Input } from "@bayes-platform/app-ui/components/input"
import { Switch } from "@bayes-platform/app-ui/components/switch"
import { Textarea } from "@bayes-platform/app-ui/components/textarea"
import { Tooltip, TooltipContent, TooltipTrigger } from "@bayes-platform/app-ui/components/tooltip"
import {
  SUB_AGENT_DESCRIPTION_MAX_LENGTH,
  type SubAgentInputDto,
  type SubAgentModeDto,
  subAgentInputSchema,
} from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { Trash2Icon } from "lucide-react"
import { useId, useState } from "react"
import { AgentTypeIcon } from "@/components/shared/AgentTypeIcon"
import { ChoiceMenu } from "@/components/shared/ChoiceMenu"
import { ConfirmDialog } from "@/components/shared/ConfirmDialog"
import { VERSION_BADGE_CLASSES } from "@/lib/version-status"
import type { SubAgentCandidate } from "../sub-agents"

export type SubAgentCardProps = {
  subAgent: SubAgentInputDto
  /** The agent it calls: a sub-agent whose agent is gone is not shown. */
  agent: SubAgentCandidate
  isDisabled: boolean
  onChange: (subAgent: SubAgentInputDto) => void
  onRemove: () => void
}

/**
 * One sub-agent an agent can call, as the Studio of apps/web shows it: the agent with whether
 * the orchestrator gets it, then its tool's name, how it is used and what it is for.
 */
export function SubAgentCard({
  subAgent,
  agent,
  isDisabled,
  onChange,
  onRemove,
}: SubAgentCardProps) {
  const { t, i18n } = useLingui()
  const id = useId()
  const [isConfirmingRemove, setIsConfirmingRemove] = useState(false)
  const name = agent.name
  const hasValidToolName = subAgentInputSchema.shape.toolName.safeParse(subAgent.toolName).success
  const numbers = new Intl.NumberFormat(i18n.locale)
  const current = numbers.format(subAgent.description.length)
  const max = numbers.format(SUB_AGENT_DESCRIPTION_MAX_LENGTH)
  const modes: { value: SubAgentModeDto; label: string }[] = [
    { value: "relay", label: t`Consulted` },
    { value: "handoff", label: t`Takes over` },
  ]
  return (
    <li className="rounded-md border">
      <div className="flex flex-wrap items-center gap-3 p-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted">
          <AgentTypeIcon type="conversation" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
            {name}
            {/* The orchestrator only gets a sub-agent that was saved at least once. */}
            {agent.isPublished ? (
              <Badge variant={subAgent.enabled ? "default" : "secondary"}>
                {subAgent.enabled ? (
                  <Trans comment="A sub-agent the agent may call">Enabled</Trans>
                ) : (
                  <Trans comment="A sub-agent the agent may not call for now">Disabled</Trans>
                )}
              </Badge>
            ) : (
              <Badge className={VERSION_BADGE_CLASSES.draft}>
                <Trans>Draft</Trans>
              </Badge>
            )}
          </p>
          <p className="text-sm text-muted-foreground">
            {subAgent.toolName}
            {subAgent.mode === "handoff" ? (
              <>
                {" "}
                <Badge variant="outline">
                  <Trans>Takes over</Trans>
                </Badge>
              </>
            ) : null}
            {agent.isPublished ? null : (
              <span className="block">
                <Trans>Not offered to the orchestrator until a version is in production.</Trans>
              </span>
            )}
          </p>
        </div>
        <Switch
          aria-label={t({ message: "Enabled", comment: "A sub-agent the agent may call" })}
          checked={subAgent.enabled}
          disabled={isDisabled}
          onCheckedChange={(isEnabled) => onChange({ ...subAgent, enabled: isEnabled })}
        />
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="text-muted-foreground hover:text-destructive"
                aria-label={t`Remove ${name}`}
                disabled={isDisabled}
                onClick={() => setIsConfirmingRemove(true)}
              />
            }
          >
            <Trash2Icon aria-hidden />
          </TooltipTrigger>
          <TooltipContent>
            <Trans comment="Takes an agent out of the sub-agents">Remove</Trans>
          </TooltipContent>
        </Tooltip>
      </div>
      <div className="grid gap-4 border-t p-4 @2xl:grid-cols-2">
        <Field data-invalid={!hasValidToolName}>
          <FieldLabel htmlFor={`${id}-tool`}>
            <Trans>Tool name</Trans>
          </FieldLabel>
          <Input
            id={`${id}-tool`}
            value={subAgent.toolName}
            placeholder="ask_specialist_agent"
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
          <FieldLabel>
            <Trans comment="How an agent uses a sub-agent">Mode</Trans>
          </FieldLabel>
          <ChoiceMenu
            label={t({ message: "Mode", comment: "How an agent uses a sub-agent" })}
            value={subAgent.mode}
            options={modes}
            isDisabled={isDisabled}
            onChange={(mode) => onChange({ ...subAgent, mode })}
          />
          <p className="text-sm text-muted-foreground">
            {subAgent.mode === "handoff" ? (
              <Trans>
                This agent talks to the user directly until its part is done, then hands the
                conversation back.
              </Trans>
            ) : (
              <Trans>
                The orchestrator calls this agent for one exchange and answers the user itself.
              </Trans>
            )}
          </p>
        </Field>
        <Field className="@2xl:col-span-2">
          <div className="flex items-center gap-2">
            <FieldLabel htmlFor={`${id}-description`}>
              <Trans>Tool description</Trans>
            </FieldLabel>
            <span className="text-sm text-muted-foreground">
              <Trans>
                {current} / {max} characters
              </Trans>
            </span>
          </div>
          <Textarea
            id={`${id}-description`}
            // Three lines tall by default, then as tall as its text.
            className="min-h-20 resize-none"
            value={subAgent.description}
            maxLength={SUB_AGENT_DESCRIPTION_MAX_LENGTH}
            disabled={isDisabled}
            onChange={(event) => onChange({ ...subAgent, description: event.target.value })}
          />
        </Field>
      </div>
      {/* Removing drops the tool name and the description the person wrote: it asks first. */}
      <ConfirmDialog
        isOpen={isConfirmingRemove}
        onOpenChange={setIsConfirmingRemove}
        title={<Trans>Remove {name} from the sub-agents?</Trans>}
        description={<Trans>The tool name and its description will be lost.</Trans>}
        confirmLabel={<Trans comment="Takes an agent out of the sub-agents">Remove</Trans>}
        isDestructive
        isPending={false}
        onConfirm={() => {
          setIsConfirmingRemove(false)
          onRemove()
        }}
      />
    </li>
  )
}
