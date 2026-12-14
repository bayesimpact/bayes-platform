import { Button } from "@bayes-platform/app-ui/components/button"
import { Trans } from "@lingui/react/macro"
import { ArrowLeftRightIcon, BotIcon, PlusIcon } from "lucide-react"
import { useState } from "react"
import { StatusPage } from "@/components/shared/StatusPage"
import { useOpenAgentCommandCenter } from "../agent-command-center-context"
import { useStudioWorkspace } from "../hooks/use-studio-workspace"
import { canCreateAgent, type StudioProject } from "../studio-projects"
import { CreateAgentDialog } from "./CreateAgentDialog"

export type NoAgentStateProps = {
  /**
   * The project whose page this is: the state names it, and its first agent is created there.
   * None on the app's home, which stands for all the person's projects.
   */
  project?: StudioProject
}

/**
 * What a person reads where there is no agent yet: on the page of a project with none, and on
 * the app's home when none of their projects has one. A person who may create agents in the
 * project creates the first one here, as the project's page of the Studio of apps/web offers
 * it; on the home, in the first project they may create one in. With somewhere else to go, an
 * agent or another such project, the command center is one click away.
 */
export function NoAgentState({ project }: NoAgentStateProps) {
  const { projects } = useStudioWorkspace()
  const openCommandCenter = useOpenAgentCommandCenter()
  const [isCreating, setIsCreating] = useState(false)
  const projectToCreateIn = project
    ? canCreateAgent(project)
      ? project
      : undefined
    : projects.find(canCreateAgent)
  const projectName = project?.name
  return (
    <>
      <StatusPage
        icon={<BotIcon aria-hidden />}
        title={
          project ? (
            <Trans>{projectName} has no agent yet</Trans>
          ) : (
            <Trans>Your workspaces have no agent yet</Trans>
          )
        }
        description={
          projectToCreateIn ? (
            <Trans>An agent can perform specific tasks based on its type and configuration.</Trans>
          ) : project ? (
            <Trans>When an agent is created in this workspace, it appears here.</Trans>
          ) : (
            <Trans>When an agent is created in one of your workspaces, it appears here.</Trans>
          )
        }
        action={
          projectToCreateIn || openCommandCenter ? (
            <div className="flex flex-wrap justify-center gap-2">
              {projectToCreateIn ? (
                <Button type="button" onClick={() => setIsCreating(true)}>
                  <PlusIcon aria-hidden />
                  <Trans>Create Agent</Trans>
                </Button>
              ) : null}
              {openCommandCenter ? (
                <Button
                  type="button"
                  variant="outline"
                  aria-haspopup="dialog"
                  onClick={openCommandCenter}
                >
                  <ArrowLeftRightIcon aria-hidden />
                  <Trans>Switch agent</Trans>
                </Button>
              ) : null}
            </div>
          ) : null
        }
      />
      {projectToCreateIn ? (
        <CreateAgentDialog
          project={projectToCreateIn}
          isOpen={isCreating}
          onOpenChange={setIsCreating}
        />
      ) : null}
    </>
  )
}
