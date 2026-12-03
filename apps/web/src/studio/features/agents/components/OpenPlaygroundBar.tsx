import { Button } from "@bayes-platform/ui/shad/button"
import { FlaskConicalIcon } from "lucide-react"
import { useTranslation } from "react-i18next"
import type { AgentLinkProps } from "@/common/components/sidebar/list/SidebarAgentSessionList"
import { playgroundAgentUrl } from "../playground-url"

/**
 * The band under an agent page's name that opens the agent in the playground, another app, in a
 * new tab. Nothing when the install does not serve the playground.
 */
export function OpenPlaygroundBar(props: AgentLinkProps) {
  const { t } = useTranslation()
  const url = playgroundAgentUrl(props)
  if (!url) return null
  return (
    <div className="border-b px-6 py-3">
      <Button asChild variant="outline" size="sm">
        <a href={url} target="_blank" rel="noopener noreferrer">
          <FlaskConicalIcon />
          {t("agent:openPlayground")}
        </a>
      </Button>
    </div>
  )
}
