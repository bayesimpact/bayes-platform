import { isApplePlatform } from "@bayes-platform/frontend-lib"
import type { MyOrganizationOutputDto } from "@bayes-platform/studio-contracts"
import { useNavigate, useParams, useSearch } from "@tanstack/react-router"
import { type ReactNode, useEffect, useState } from "react"
import { AgentCommandCenterContext } from "../agent-command-center-context"
import { organizationsOf } from "../command-center"
import { agentPathParams } from "../find-agent"
import { useStudioWorkspace } from "../hooks/use-studio-workspace"
import { flattenStudioAgents, listEmptyStudioProjects, type StudioAgent } from "../studio-agents"
import { canCreateAgent, canCreateProject, type StudioProject } from "../studio-projects"
import { AgentCommandCenter } from "./AgentCommandCenter"
import { CreateAgentDialog } from "./CreateAgentDialog"
import { CreateWorkspaceDialog } from "./CreateWorkspaceDialog"

export type AgentCommandCenterProviderProps = {
  children: ReactNode
}

/**
 * Gives every signed-in page the command center that switches agent, which ⌘K opens (Ctrl+K
 * outside Apple systems), and so do the buttons that read `useOpenAgentCommandCenter` and an
 * agent's URL with `switchAgent`, where the app's home sends a person with several agents. It
 * lists the agents, then the projects with no agent yet, whose page creates their first one,
 * and creates a project for a person who may. A
 * person with a single place to go, one agent or one such project, and no agent or project to
 * create, gets none: no dialog, and the shortcut stays the browser's.
 */
export function AgentCommandCenterProvider({ children }: AgentCommandCenterProviderProps) {
  const workspace = useStudioWorkspace()
  const { groups } = workspace
  const emptyProjects = listEmptyStudioProjects(workspace)
  const navigate = useNavigate()
  const { agentId, projectId } = useParams({ strict: false })
  const isAskedByUrl = useSearch({ strict: false, select: (search) => search.switchAgent === true })
  const [isOpenedHere, setIsOpenedHere] = useState(false)
  // The project whose first agent the person creates from the command center.
  const [projectToCreateIn, setProjectToCreateIn] = useState<StudioProject | null>(null)
  // The organization the person creates a project in from the command center.
  const [organizationToCreateIn, setOrganizationToCreateIn] =
    useState<MyOrganizationOutputDto | null>(null)
  // With several places to go, or an agent or a project to create: the command center is
  // where they all are.
  const hasSeveralPlaces =
    flattenStudioAgents(groups).length + emptyProjects.length > 1 ||
    // With no agent at all, the page the home opens offers the first one.
    (groups.length > 0 && workspace.projects.some(canCreateAgent)) ||
    organizationsOf(workspace.projects).some(canCreateProject)
  // The page of a project shows while the URL names it and no agent.
  const currentProjectId = agentId === undefined ? projectId : undefined
  const isOpen = isOpenedHere || isAskedByUrl

  // The shortcut is a key of the window, which an effect subscribes to.
  useEffect(() => {
    if (!hasSeveralPlaces) return
    const handleKeyDown = (event: KeyboardEvent) => {
      const hasModifier = isApplePlatform() ? event.metaKey : event.ctrlKey
      if (!hasModifier || event.altKey || event.shiftKey || event.key.toLowerCase() !== "k") return
      event.preventDefault()
      setIsOpenedHere((wasOpen) => !wasOpen)
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [hasSeveralPlaces])

  /** Forgets the URL's request, so the page shows without the dialog, and a reload too. */
  const forgetUrlRequest = () =>
    navigate({
      to: ".",
      search: (previous) => ({ ...previous, switchAgent: undefined }),
      replace: true,
    })

  const handleOpenChange = (isNowOpen: boolean) => {
    setIsOpenedHere(isNowOpen)
    if (!isNowOpen && isAskedByUrl) void forgetUrlRequest()
  }

  const handleSelect = (agent: StudioAgent) => {
    setIsOpenedHere(false)
    if (agent.id === agentId) {
      if (isAskedByUrl) void forgetUrlRequest()
      return
    }
    // The page the home opened with the dialog was only a step: the agent chosen takes its place.
    void navigate({
      to: "/o/$organizationId/p/$projectId/a/$agentId",
      params: agentPathParams(agent),
      replace: isAskedByUrl,
    })
  }

  const handleSelectProject = (project: StudioProject) => {
    setIsOpenedHere(false)
    if (project.id === currentProjectId) return
    void navigate({
      to: "/o/$organizationId/p/$projectId",
      params: { organizationId: project.organization.id, projectId: project.id },
      replace: isAskedByUrl,
    })
  }

  /** The dialog that creates an agent takes the place of the command center. */
  const handleCreateAgent = (project: StudioProject) => {
    handleOpenChange(false)
    setProjectToCreateIn(project)
  }

  /** The dialog that creates a project takes the place of the command center too. */
  const handleCreateProject = (organization: MyOrganizationOutputDto) => {
    handleOpenChange(false)
    setOrganizationToCreateIn(organization)
  }

  return (
    <AgentCommandCenterContext value={hasSeveralPlaces ? () => setIsOpenedHere(true) : null}>
      {children}
      {hasSeveralPlaces ? (
        <AgentCommandCenter
          groups={groups}
          emptyProjects={emptyProjects}
          currentAgentId={agentId}
          currentProjectId={currentProjectId}
          isOpen={isOpen}
          onOpenChange={handleOpenChange}
          onSelect={handleSelect}
          onSelectProject={handleSelectProject}
          onCreateAgent={handleCreateAgent}
          onCreateProject={handleCreateProject}
        />
      ) : null}
      {projectToCreateIn ? (
        <CreateAgentDialog
          project={projectToCreateIn}
          isOpen
          onOpenChange={(isNowOpen) => {
            if (!isNowOpen) setProjectToCreateIn(null)
          }}
        />
      ) : null}
      {organizationToCreateIn ? (
        <CreateWorkspaceDialog
          organization={organizationToCreateIn}
          isOpen
          onOpenChange={(isNowOpen) => {
            if (!isNowOpen) setOrganizationToCreateIn(null)
          }}
        />
      ) : null}
    </AgentCommandCenterContext>
  )
}
