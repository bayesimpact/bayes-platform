import { SidebarMenuSubButton, SidebarMenuSubItem } from "@bayes-platform/ui/shad/sidebar"
import { FlaskConicalIcon } from "lucide-react"
import { useTranslation } from "react-i18next"
import { type PlaygroundAgentIds, playgroundAgentUrl } from "../playground-url"

/**
 * The first line under an agent of the sidebar: it opens the agent in the playground, another
 * app, so a plain link loads it. Nothing when the install does not serve the playground.
 */
export function OpenPlaygroundSidebarLink(props: PlaygroundAgentIds) {
  const { t } = useTranslation()
  const url = playgroundAgentUrl(props)
  if (!url) return null
  return (
    <SidebarMenuSubItem>
      <SidebarMenuSubButton asChild>
        <a href={url}>
          <FlaskConicalIcon />
          <span>{t("agent:openPlayground")}</span>
        </a>
      </SidebarMenuSubButton>
    </SidebarMenuSubItem>
  )
}
