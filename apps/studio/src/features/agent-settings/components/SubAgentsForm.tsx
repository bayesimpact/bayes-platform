import { Badge } from "@bayes-platform/app-ui/components/badge"
import { Button } from "@bayes-platform/app-ui/components/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@bayes-platform/app-ui/components/empty"
import { Field, FieldLabel } from "@bayes-platform/app-ui/components/field"
import {
  type AgentParamsDto,
  replaceSubAgentsInputSchema,
  SUB_AGENTS_MAX,
  type SubAgentInputDto,
} from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { BotIcon, PlusIcon } from "lucide-react"
import { toast } from "sonner"
import { AgentTypeIcon } from "@/components/shared/AgentTypeIcon"
import { VERSION_BADGE_CLASSES } from "@/lib/version-status"
import { useReplaceSubAgents } from "../api/mutations"
import { useLiveDraft } from "../hooks/use-live-draft"
import { newSubAgent, type SubAgentCandidate } from "../sub-agents"
import { AgentInstructionsSheet } from "./AgentInstructionsSheet"
import { LiveSettingsSection } from "./LiveSettingsSection"
import { SubAgentCard } from "./SubAgentCard"

export type SubAgentsFormProps = {
  agent: AgentParamsDto
  /** The sub-agents as last saved. */
  saved: SubAgentInputDto[]
  /** The other conversation agents of the project, which the agent can call. */
  candidates: SubAgentCandidate[]
  isDisabled: boolean
}

/**
 * The sub-agents an agent can call, and the agents of its project it could call too. They are
 * not part of the draft: nothing is saved until the person saves, and a save applies at once.
 * The panel keeps what is not saved yet (`useLiveDraft`), so it outlives the tab.
 */
export function SubAgentsForm({ agent, saved, candidates, isDisabled }: SubAgentsFormProps) {
  const { t } = useLingui()
  const {
    value: subAgents,
    hasChanges,
    setValue: setSubAgents,
    reset,
  } = useLiveDraft("subAgents", saved)
  const replace = useReplaceSubAgents(agent, reset)
  const parsed = replaceSubAgentsInputSchema.safeParse({ subAgents })
  const calledIds = subAgents.map((subAgent) => subAgent.childAgentId)
  const available = candidates
    .filter((candidate) => !calledIds.includes(candidate.id))
    .sort((first, second) => first.name.localeCompare(second.name))

  const handleSave = () => {
    if (!parsed.success) return
    replace.mutate(parsed.data.subAgents, {
      onSuccess: () => toast.success(t`Sub-agents updated successfully`),
      onError: () => toast.error(t`Failed to update sub-agents`),
    })
  }

  return (
    <LiveSettingsSection
      hasChanges={hasChanges}
      isSaving={replace.isPending}
      isValid={parsed.success}
      hasFailed={replace.isError}
      isDisabled={isDisabled}
      onSave={handleSave}
      onReset={reset}
    >
      <Field>
        <FieldLabel>
          <Trans>Sub-agents</Trans>
        </FieldLabel>
        {subAgents.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <BotIcon aria-hidden />
              </EmptyMedia>
              <EmptyTitle>
                <Trans>No sub-agents</Trans>
              </EmptyTitle>
              <EmptyDescription>
                <Trans>This agent answers directly without delegating to another agent.</Trans>
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ul className="flex flex-col gap-3">
            {subAgents.map((subAgent) => {
              const candidate = candidates.find((other) => other.id === subAgent.childAgentId)
              // An agent that left the project, or that the person may not read, is not shown.
              if (!candidate) return null
              return (
                <SubAgentCard
                  key={subAgent.childAgentId}
                  subAgent={subAgent}
                  agent={candidate}
                  isDisabled={isDisabled}
                  onChange={(changed) =>
                    setSubAgents(
                      subAgents.map((other) =>
                        other.childAgentId === subAgent.childAgentId ? changed : other,
                      ),
                    )
                  }
                  onRemove={() =>
                    setSubAgents(
                      subAgents.filter((other) => other.childAgentId !== subAgent.childAgentId),
                    )
                  }
                />
              )
            })}
          </ul>
        )}
      </Field>

      {available.length > 0 ? (
        <Field>
          <FieldLabel>
            <Trans>Available conversation agents</Trans>
          </FieldLabel>
          <ul className="grid gap-3 @2xl:grid-cols-2">
            {available.map((candidate) => {
              const name = candidate.name
              return (
                <li key={candidate.id} className="flex flex-col gap-3 rounded-md border p-3">
                  <div className="flex items-center gap-3">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted">
                      <AgentTypeIcon type="conversation" />
                    </span>
                    <p className="flex min-w-0 flex-wrap items-center gap-2 text-sm font-medium">
                      {name}
                      {/* An agent never saved is not offered to the orchestrator until it is. */}
                      {candidate.isPublished ? null : (
                        <Badge className={VERSION_BADGE_CLASSES.draft}>
                          <Trans>Draft</Trans>
                        </Badge>
                      )}
                    </p>
                  </div>
                  {/* On a line of their own, under the name: the name keeps the whole width. */}
                  <div className="flex items-center justify-between gap-2">
                    <AgentInstructionsSheet
                      agent={{ ...agent, agentId: candidate.id }}
                      agentName={name}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-label={t`Add ${name}`}
                      disabled={isDisabled || subAgents.length >= SUB_AGENTS_MAX}
                      onClick={() =>
                        setSubAgents([
                          ...subAgents,
                          newSubAgent(candidate, t`Route specialized requests to ${name}.`),
                        ])
                      }
                    >
                      <PlusIcon data-icon="inline-start" aria-hidden />
                      <Trans comment="Adds an agent to the sub-agents another agent can call">
                        Add
                      </Trans>
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>
        </Field>
      ) : // Every agent is a sub-agent already: nothing more to say. With no sub-agent either, the
      // project has no other agent, and the person must know why nothing can be added.
      subAgents.length === 0 ? (
        <p className="rounded-md border border-dashed px-4 py-3 text-sm text-muted-foreground">
          <Trans>No other conversation agents are available.</Trans>
        </p>
      ) : null}
    </LiveSettingsSection>
  )
}
