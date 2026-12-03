import { SidebarMenuSubButton, SidebarMenuSubItem } from "@bayes-platform/ui/shad/sidebar"
import { FlaskConicalIcon } from "lucide-react"
import { useTranslation } from "react-i18next"
import type { AgentLinkProps } from "@/common/components/sidebar/list/SidebarAgentSessionList"
import { playgroundAgentUrl } from "../playground-url"

/**
 * The first line under an agent of the sidebar: it opens the agent in the playground, another
 * app, in a new tab. Nothing when the install does not serve the playground.
 */
export function OpenPlaygroundSidebarLink(props: AgentLinkProps) {
  const { t } = useTranslation()
  const url = playgroundAgentUrl(props)
  if (!url) return null
  return (
    <SidebarMenuSubItem>
      <SidebarMenuSubButton asChild>
        <a href={url} target="_blank" rel="noopener noreferrer">
          <FlaskConicalIcon />
          <span>{t("agent:openPlayground")}</span>
        </a>
      </SidebarMenuSubButton>
    </SidebarMenuSubItem>
  )
}
