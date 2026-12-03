import { Wrap } from "@/common/components/layouts/Wrap"
import { SidebarAgentList } from "@/common/components/sidebar/list/SidebarAgentList"
import { SidebarLayout } from "@/common/components/sidebar/SidebarLayout"
import { agentsActions } from "@/common/features/agents/agents.slice"
import { selectMe } from "@/common/features/me/me.selectors"
import { selectCurrentOrganization } from "@/common/features/organizations/organizations.selectors"
import { selectCurrentProjectData } from "@/common/features/projects/projects.selectors"
import { useMount } from "@/common/hooks/use-mount"
import { usePreventLeave } from "@/common/hooks/use-prevent-leave"
import { useValue } from "@/common/hooks/use-value"
import { useAppSelector } from "@/common/store/hooks"
import { DotsBackground } from "@/studio/components/DotsBackground"
import { SidebarAgentCreatorButton } from "@/studio/features/agents/components/AgentCreator"
import { OpenPlaygroundSidebarLink } from "@/studio/features/agents/components/OpenPlaygroundSidebarLink"
import { PlaygroundAgentSessionCreator } from "@/studio/features/agents/components/PlaygroundAgentSessionCreator"
import { hasPlayground } from "@/studio/features/agents/playground-url"
import { selectUploaderState } from "../features/documents/documents.selectors"
import { useHelpLauncher } from "../hooks/use-help-launcher"
import { StudioRoutes } from "../routes/helpers"
import { SidebarFooterChildren } from "../routes/SidebarFooterChildren"

export function StudioLayout({ children }: { children: React.ReactNode }) {
  const user = useValue(selectMe)
  const organization = useValue(selectCurrentOrganization)
  const project = useValue(selectCurrentProjectData)

  // The sidebar, the agent creator and the agent pages read the project's model catalog.
  useMount({
    actions: {
      mount: agentsActions.mountAvailableModels,
      unmount: agentsActions.unmountAvailableModels,
    },
    refreshOn: [project.id],
  })

  const uploaderState = useAppSelector(selectUploaderState)
  usePreventLeave(uploaderState.status === "uploading")
  useHelpLauncher()

  return (
    <SidebarLayout
      organization={organization}
      sidebarContentChildren={
        <SidebarAgentList
          organizationId={organization.id}
          project={project}
          action={<SidebarAgentCreatorButton project={project} />}
          sessionCreator={PlaygroundAgentSessionCreator}
          // No link, and no empty line under the open agent, where no playground is served.
          agentLink={hasPlayground() ? OpenPlaygroundSidebarLink : undefined}
        />
      }
      user={{ name: user.name, email: user.email }}
      sidebarFooterChildren={<SidebarFooterChildren project={project} />}
      routes={StudioRoutes}
    >
      <DotsBackground className="flex-1">
        <Wrap>{children}</Wrap>
      </DotsBackground>
    </SidebarLayout>
  )
}
