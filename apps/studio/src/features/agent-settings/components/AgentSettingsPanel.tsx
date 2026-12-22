import { Button } from "@bayes-platform/app-ui/components/button"
import { Skeleton } from "@bayes-platform/app-ui/components/skeleton"
import { SidePanel } from "@bayes-platform/app-ui/compositions/SidePanel"
import type { AgentParamsDto, AgentTypeDto } from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { useQuery } from "@tanstack/react-query"
import { agentVersionsQueryOptions } from "@/features/conversation"
import {
  openingOf,
  SETTINGS_PANEL_ID,
  SETTINGS_PANEL_TITLE,
  useAgentSettingsPanel,
} from "../agent-settings-panel-context"
import type { SubAgentCandidate } from "../sub-agents"
import { AgentSettingsForm } from "./AgentSettingsForm"
import type { SettingsAction } from "./SettingsTabsNav"

export type AgentSettingsPanelProps = {
  pageActions: SettingsAction[] | undefined
  agent: AgentParamsDto
  agentType: AgentTypeDto
  /** Whether the person may change the agent's settings. */
  canEdit: boolean
  /** The feature flags of the agent's project, which open some tabs and some settings. */
  featureFlags: string[]
  /** What the person may do on the agent's project. */
  projectPermissions: string[]
  /** The other agents of the project, which the agent can call. */
  otherAgents: SubAgentCandidate[]
  /** Opens the history of the agent's versions, on a revision when one is given. */
  onShowVersions: (revision?: number) => void
}

/**
 * The panel of the agent's settings beside the playground, while the person keeps it open. It
 * edits the draft, or starts one from the newest saved version: the versions come draft first.
 */
export function AgentSettingsPanel({
  pageActions,
  agent,
  agentType,
  canEdit,
  featureFlags,
  projectPermissions,
  otherAgents,
  onShowVersions,
}: AgentSettingsPanelProps) {
  const { t } = useLingui()
  const panel = useAgentSettingsPanel()
  const isPage = pageActions !== undefined
  // useQuery: the panel shows beside a page that must not wait for it, with its own skeleton and
  // its own failure.
  const versions = useQuery({
    ...agentVersionsQueryOptions(agent),
    enabled: isPage || panel.isOpen,
  })
  if (!isPage && !panel.isOpen) return null
  if (!versions.data?.[0]) {
    const status = versions.data ? (
      <p className="text-sm text-muted-foreground">
        <Trans>This agent has no settings yet.</Trans>
      </p>
    ) : versions.isPending || versions.isFetching ? (
      <div aria-busy="true" className="flex flex-col gap-3">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-20 w-full" />
      </div>
    ) : (
      <div role="alert" className="flex flex-col items-start gap-2 text-sm">
        <p className="text-muted-foreground">
          <Trans>The settings of this agent could not load.</Trans>
        </p>
        <Button type="button" variant="outline" size="sm" onClick={() => void versions.refetch()}>
          <Trans>Try again</Trans>
        </Button>
      </div>
    )
    if (isPage) return status
    return (
      <SidePanel
        id={SETTINGS_PANEL_ID}
        title={t(SETTINGS_PANEL_TITLE)}
        onClose={panel.close}
        {...openingOf(panel)}
      >
        {status}
      </SidePanel>
    )
  }
  const edited = versions.data[0]
  return (
    <AgentSettingsForm
      // Another agent's settings start a form of their own.
      key={`${agent.agentId}:${panel.draftGeneration}`}
      agent={agent}
      agentType={agentType}
      version={edited}
      // The versions come draft first, then the saved ones, newest first.
      savedVersion={versions.data.find((version) => !version.isDraft)}
      onShowVersions={onShowVersions}
      canEdit={canEdit}
      featureFlags={featureFlags}
      projectPermissions={projectPermissions}
      otherAgents={otherAgents}
      pageActions={pageActions}
      onClose={panel.close}
    />
  )
}
