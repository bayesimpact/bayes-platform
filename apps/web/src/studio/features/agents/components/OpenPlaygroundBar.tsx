import { Button } from "@bayes-platform/ui/shad/button"
import { FlaskConicalIcon } from "lucide-react"
import { useTranslation } from "react-i18next"
import type { AgentLinkProps } from "@/common/components/sidebar/list/SidebarAgentSessionList"
import { PlaygroundRoutes } from "@/common/routes/playground-routes"

/**
 * The band under an agent page's name that opens the agent in the playground, another app, in a
 * new tab.
 */
export function OpenPlaygroundBar(props: AgentLinkProps) {
  const { t } = useTranslation()
  return (
    <div className="border-b px-6 py-3">
      <Button asChild variant="outline" size="sm">
        <a href={PlaygroundRoutes.agent.build(props)} target="_blank" rel="noopener noreferrer">
          <FlaskConicalIcon />
          {t("agent:openPlayground")}
        </a>
      </Button>
    </div>
  )
}
