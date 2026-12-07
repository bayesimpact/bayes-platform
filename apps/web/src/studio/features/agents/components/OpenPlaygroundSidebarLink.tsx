import { SidebarMenuSubButton, SidebarMenuSubItem } from "@bayes-platform/ui/shad/sidebar"
import { FlaskConicalIcon } from "lucide-react"
import { useTranslation } from "react-i18next"
import type { AgentLinkProps } from "@/common/components/sidebar/list/SidebarAgentList"
import { PlaygroundRoutes } from "@/common/routes/playground-routes"

/**
 * The line under the open agent of the sidebar: it opens the agent in the playground, another
 * app, in the same tab.
 */
export function OpenPlaygroundSidebarLink(props: AgentLinkProps) {
  const { t } = useTranslation()
  return (
    <SidebarMenuSubItem>
      <SidebarMenuSubButton asChild>
        <a href={PlaygroundRoutes.agent.build(props)}>
          <FlaskConicalIcon />
          <span>{t("agent:openPlayground")}</span>
        </a>
      </SidebarMenuSubButton>
    </SidebarMenuSubItem>
  )
}
