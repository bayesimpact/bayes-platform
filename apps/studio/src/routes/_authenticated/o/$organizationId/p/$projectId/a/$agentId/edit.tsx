import { buttonVariants } from "@bayes-platform/app-ui/components/button"
import { startQuery } from "@bayes-platform/frontend-lib"
import { Trans, useLingui } from "@lingui/react/macro"
import { createFileRoute, redirect } from "@tanstack/react-router"
import { cn } from "cn"
import { ArrowLeftIcon, CodeXmlIcon, PencilIcon, TagsIcon } from "lucide-react"
import { AgentTypeIcon } from "@/components/shared/AgentTypeIcon"
import { NewReleaseBanner } from "@/components/shared/NewReleaseBanner"
import { VersionStatusMark } from "@/components/shared/VersionStatusMark"
import {
  DeprecatedModelBanner,
  type SettingsAction,
  tabOfOldEditorLink,
  useHasSessionCategories,
} from "@/features/agent-settings"
import { useVersionHistory } from "@/features/agent-versions"
import { agentPathParams, canUpdateAgent, hasAgentEmbed, useCurrentAgent } from "@/features/agents"
import { agentVersionsQueryOptions } from "@/features/conversation"
import { DRAFT_TEXT_CLASSES, PRODUCTION_TEXT_CLASSES } from "@/lib/version-status"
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
  const { t } = useLingui()
  const agent = useCurrentAgent(Route.useRouteContext().agent)
  const params = agentPathParams(agent)
  const history = useVersionHistory()
  const production = agent.productionRevision
  const studioLink = useStudioAgentLink(agent)
  const navigate = Route.useNavigate()
  const hasCategories = useHasSessionCategories(params, agent.type)
  const open = (sheet: "rename" | "categories" | "embed") =>
    void navigate({ search: (previous) => ({ ...previous, [sheet]: true }) })

  const actions: SettingsAction[] = []
  if (canUpdateAgent(agent)) {
    actions.push({
      icon: PencilIcon,
      label: t({ message: "Rename agent", comment: "Opens the sheet that renames an agent" }),
      onClick: () => open("rename"),
    })
  }
  if (hasCategories) {
    actions.push({
      icon: TagsIcon,
      label: t({
        message: "Conversation categories",
        comment: "Opens the sheet of the categories an agent sorts its conversations in",
      }),
      onClick: () => open("categories"),
    })
  }
  if (hasAgentEmbed(agent)) {
    actions.push({
      icon: CodeXmlIcon,
      label: t({
        message: "Embed",
        comment: "Opens the sheet of how an agent is embedded outside the platform",
      }),
      onClick: () => open("embed"),
    })
  }

  return (
    <main className="h-svh overflow-y-auto">
      <NewReleaseBanner />
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-4 md:px-8 md:pb-12">
        <a
          {...studioLink}
          className={buttonVariants({
            variant: "ghost",
            size: "sm",
            className: "-ml-2 self-start",
          })}
        >
          <ArrowLeftIcon aria-hidden />
          <Trans>Back</Trans>
        </a>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight [&>svg]:shrink-0">
            <AgentTypeIcon type={agent.type} />
            <span className="wrap-anywhere">{agent.name}</span>
          </h1>
          {production === null ? (
            <span className={cn(DRAFT_TEXT_CLASSES, "text-xs font-medium")}>
              <Trans>Not in production</Trans>
            </span>
          ) : (
            <button
              type="button"
              className={cn(
                PRODUCTION_TEXT_CLASSES,
                "flex items-center gap-1.5 text-xs font-medium enabled:hover:underline",
              )}
              disabled={!canUpdateAgent(agent)}
              aria-haspopup="dialog"
              onClick={() => history.show(production)}
            >
              <VersionStatusMark status="production" />
              <Trans>In production</Trans> v{production}
            </button>
          )}
        </div>
        {production !== null && (agent.productionName || agent.productionDescription) ? (
          <div className="-mt-3 text-sm wrap-anywhere">
            {agent.productionName ? <p className="font-medium">{agent.productionName}</p> : null}
            {agent.productionDescription ? (
              <p className="whitespace-pre-line text-muted-foreground">
                {agent.productionDescription}
              </p>
            ) : null}
          </div>
        ) : null}
        <DeprecatedModelBanner agent={params} />
        <AgentSettings agent={agent} agentParams={params} pageActions={actions} />
      </div>
    </main>
  )
}
