import { Button } from "@bayes-platform/app-ui/components/button"
import { AGENT_CREATE_PERMISSION } from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import { BotIcon, PlusIcon } from "lucide-react"
import { useState } from "react"
import { StatusPage } from "@/components/shared/StatusPage"
import { useStudioWorkspace } from "../hooks/use-studio-workspace"
import { CreateAgentDialog } from "./CreateAgentDialog"

/**
 * The app of a person whose projects have no agent yet. A person who may create agents in one of
 * their projects creates the first one here, in the first such project.
 */
export function NoAgentState() {
  const { projects } = useStudioWorkspace()
  const [isCreating, setIsCreating] = useState(false)
  const project = projects.find((candidate) =>
    candidate.permissions.includes(AGENT_CREATE_PERMISSION),
  )
  return (
    <>
      <StatusPage
        icon={<BotIcon aria-hidden />}
        title={<Trans>Your projects have no agent yet</Trans>}
        description={
          project ? (
            <Trans>An agent can perform specific tasks based on its type and configuration.</Trans>
          ) : (
            <Trans>When an agent is created in one of your projects, it appears here.</Trans>
          )
        }
        action={
          project ? (
            <Button type="button" onClick={() => setIsCreating(true)}>
              <PlusIcon aria-hidden />
              <Trans>Create Agent</Trans>
            </Button>
          ) : null
        }
      />
      {project ? (
        <CreateAgentDialog project={project} isOpen={isCreating} onOpenChange={setIsCreating} />
      ) : null}
    </>
  )
}
