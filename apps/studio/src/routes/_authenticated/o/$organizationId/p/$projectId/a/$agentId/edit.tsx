import { Button, buttonVariants } from "@bayes-platform/app-ui/components/button"
import { startQuery } from "@bayes-platform/frontend-lib"
import { Trans } from "@lingui/react/macro"
import { createFileRoute, redirect } from "@tanstack/react-router"
import { ArrowLeftIcon, CodeXmlIcon, HistoryIcon, PencilIcon, TagsIcon } from "lucide-react"
import { PageHeader } from "@/components/shared/PageHeader"
import { tabOfOldEditorLink, useHasSessionCategories } from "@/features/agent-settings"
import { useVersionHistory } from "@/features/agent-versions"
import { agentPathParams, canUpdateAgent, hasAgentEmbed, useCurrentAgent } from "@/features/agents"
import { agentVersionsQueryOptions } from "@/features/conversation"
import { AgentSettings } from "@/routes/-components/AgentSettings"
import { useStudioAgentLink } from "@/routes/-components/use-studio-agent-link"

export const Route = createFileRoute(
  "/_authenticated/o/$organizationId/p/$projectId/a/$agentId/edit",
)({
  beforeLoad: ({ params, search }) => {
    const tab = tabOfOldEditorLink(search.tab)
    const sheet = tab === "embed" || tab === "categories" ? tab : undefined
    if (!sheet && tab === search.tab) return
    throw redirect({
      to: "/o/$organizationId/p/$projectId/a/$agentId/edit",
      params,
      search: sheet ? { ...search, [sheet]: true, tab: undefined } : { ...search, tab },
      replace: true,
    })
  },
  loader: ({ context, params }) => {
    startQuery(context.queryClient, agentVersionsQueryOptions(params))
  },
  component: AgentEditorPage,
})

function AgentEditorPage() {
  const agent = useCurrentAgent(Route.useRouteContext().agent)
  const params = agentPathParams(agent)
  const studioLink = useStudioAgentLink(agent)
  const navigate = Route.useNavigate()
  const history = useVersionHistory()
  const hasCategories = useHasSessionCategories(params, agent.type)
  const open = (sheet: "rename" | "categories" | "embed") =>
    void navigate({ search: (previous) => ({ ...previous, [sheet]: true }) })

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 md:px-8">
      <PageHeader
        title={agent.name}
        back={
          <a {...studioLink} className={buttonVariants({ variant: "ghost", size: "sm" })}>
            <ArrowLeftIcon aria-hidden />
            <Trans>Back</Trans>
          </a>
        }
        actions={
          <>
            {canUpdateAgent(agent) ? (
              <Button variant="outline" size="sm" onClick={() => open("rename")}>
                <PencilIcon aria-hidden />
                <span className="md:max-xl:sr-only">
                  <Trans comment="Opens the sheet that renames an agent">Rename agent</Trans>
                </span>
              </Button>
            ) : null}
            {hasCategories ? (
              <Button variant="outline" size="sm" onClick={() => open("categories")}>
                <TagsIcon aria-hidden />
                <span className="md:max-xl:sr-only">
                  <Trans comment="Opens the sheet of the categories an agent sorts its conversations in">
                    Conversation categories
                  </Trans>
                </span>
              </Button>
            ) : null}
            {hasAgentEmbed(agent) ? (
              <Button variant="outline" size="sm" onClick={() => open("embed")}>
                <CodeXmlIcon aria-hidden />
                <span className="md:max-xl:sr-only">
                  <Trans comment="Opens the sheet of how an agent is embedded outside the platform">
                    Embed
                  </Trans>
                </span>
              </Button>
            ) : null}
            <Button size="sm" onClick={() => history.show()}>
              <HistoryIcon aria-hidden />
              <span className="md:max-xl:sr-only">
                <Trans>Version history</Trans>
              </span>
            </Button>
          </>
        }
      />
      <AgentSettings agent={agent} agentParams={params} isPage />
    </div>
  )
}
