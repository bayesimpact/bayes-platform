import { Button } from "@bayes-platform/app-ui/components/button"
import {
  type AgentParamsDto,
  replaceSubAgentsInputSchema,
  SUB_AGENTS_MAX,
  type SubAgentInputDto,
} from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { PlusIcon } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { useReplaceSubAgents } from "../api/mutations"
import { newSubAgent, type SubAgentCandidate } from "../sub-agents"
import { LiveSaveBar } from "./LiveSaveBar"
import { LiveSettingNotice } from "./LiveSettingNotice"
import { SubAgentCard } from "./SubAgentCard"

export type SubAgentsFormProps = {
  agent: AgentParamsDto
  /** The sub-agents as last saved. */
  saved: SubAgentInputDto[]
  /** The other agents of the project, which the agent can call. */
  candidates: SubAgentCandidate[]
  isDisabled: boolean
}

/**
 * The sub-agents an agent can call, and the agents of its project it could call too. They are
 * not part of the draft: nothing is saved until the person saves, and a save applies at once.
 */
export function SubAgentsForm({ agent, saved, candidates, isDisabled }: SubAgentsFormProps) {
  const { t } = useLingui()
  const replace = useReplaceSubAgents(agent)
  const [subAgents, setSubAgents] = useState(saved)
  const hasChanges = JSON.stringify(subAgents) !== JSON.stringify(saved)
  const parsed = replaceSubAgentsInputSchema.safeParse({ subAgents })
  const calledIds = subAgents.map((subAgent) => subAgent.childAgentId)
  const available = candidates.filter((candidate) => !calledIds.includes(candidate.id))

  const handleSave = () => {
    if (!parsed.success) return
    replace.mutate(parsed.data.subAgents, {
      onSuccess: (next) => {
        setSubAgents(next)
        toast.success(t`Sub-agents updated successfully`)
      },
    })
  }

  return (
    <div className="flex flex-col gap-4">
      <LiveSettingNotice />
      {subAgents.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          <Trans>This agent answers directly without delegating to another agent.</Trans>
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {subAgents.map((subAgent) => (
            <SubAgentCard
              key={subAgent.childAgentId}
              subAgent={subAgent}
              agentName={
                candidates.find((candidate) => candidate.id === subAgent.childAgentId)?.name ?? null
              }
              isDisabled={isDisabled}
              onChange={(changed) =>
                setSubAgents(
                  subAgents.map((candidate) =>
                    candidate.childAgentId === subAgent.childAgentId ? changed : candidate,
                  ),
                )
              }
              onRemove={() =>
                setSubAgents(
                  subAgents.filter((candidate) => candidate.childAgentId !== subAgent.childAgentId),
                )
              }
            />
          ))}
        </ul>
      )}
      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">
          <Trans>Available conversation agents</Trans>
        </h3>
        {available.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            <Trans>No other conversation agents are available.</Trans>
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {available.map((candidate) => {
              const name = candidate.name
              return (
                <li key={candidate.id} className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate text-sm">{name}</span>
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
                </li>
              )
            })}
          </ul>
        )}
      </section>
      {isDisabled ? null : (
        <LiveSaveBar
          hasChanges={hasChanges}
          isSaving={replace.isPending}
          isValid={parsed.success}
          hasFailed={replace.isError}
          onSave={handleSave}
          onReset={() => setSubAgents(saved)}
        />
      )}
    </div>
  )
}
