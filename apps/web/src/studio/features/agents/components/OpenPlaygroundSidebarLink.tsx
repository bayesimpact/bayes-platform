import { SidebarMenuSubButton, SidebarMenuSubItem } from "@bayes-platform/ui/shad/sidebar"
import { FlaskConicalIcon } from "lucide-react"
import { useTranslation } from "react-i18next"
import type { AgentLinkProps } from "@/common/components/sidebar/list/SidebarAgentSessionList"
import { PlaygroundRoutes } from "@/common/routes/playground-routes"

/**
 * The first line under an agent of the sidebar: it opens the agent in the playground, another
 * app, in a new tab.
 */
export function OpenPlaygroundSidebarLink(props: AgentLinkProps) {
  const { t } = useTranslation()
  return (
    <SidebarMenuSubItem>
      <SidebarMenuSubButton asChild>
        <a href={PlaygroundRoutes.agent.build(props)} target="_blank" rel="noopener noreferrer">
          <FlaskConicalIcon />
          <span>{t("agent:openPlayground")}</span>
        </a>
      </SidebarMenuSubButton>
    </SidebarMenuSubItem>
  )
}
