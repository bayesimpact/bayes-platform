import { Button } from "@bayes-platform/app-ui/components/button"
import { Tabs, TabsContent } from "@bayes-platform/app-ui/components/tabs"
import { SidePanel } from "@bayes-platform/app-ui/compositions/SidePanel"
import {
  AGENT_MCP_FEATURE_FLAG,
  AGENT_MEMORY_FEATURE_FLAG,
  type AgentParamsDto,
  type AgentTypeDto,
  type AgentVersionOutputDto,
  DOCUMENT_READ_PERMISSION,
  DOCUMENT_UPDATE_PERMISSION,
  EMBEDDING_MODELS_FEATURE_FLAG,
  PRIORITY_CALLS_FEATURE_FLAG,
  PROMPT_VARIABLES_FEATURE_FLAG,
} from "@bayes-platform/studio-contracts"
import type { MessageDescriptor } from "@lingui/core"
import { msg } from "@lingui/core/macro"
import { Trans, useLingui } from "@lingui/react/macro"
import { useQuery } from "@tanstack/react-query"
import { HistoryIcon } from "lucide-react"
import { useImperativeHandle, useState } from "react"
import {
  openingOf,
  SETTINGS_PANEL_ID,
  SETTINGS_PANEL_TITLE,
  useAgentSettingsPanel,
} from "../agent-settings-panel-context"
import { mcpServersQueryOptions } from "../api/queries"
import { useAutosavedSettings } from "../hooks/use-autosaved-settings"
import { formValuesOf } from "../schemas"
import { mcpServersFor, type SettingsTab, settingsTabsOf, shownTabOf } from "../settings-tabs"
import type { SubAgentCandidate } from "../sub-agents"
import { GeneralSettingsFields } from "./GeneralSettingsFields"
import { McpServersSettings } from "./McpServersSettings"
import { ModelSettingsFields } from "./ModelSettingsFields"
import { OutputSettingsFields } from "./OutputSettingsFields"
import { SettingsPanelFooter } from "./SettingsPanelFooter"
import { type SettingsAction, SettingsTabsNav } from "./SettingsTabsNav"
import { SourcesSettingsFields } from "./SourcesSettingsFields"
import { SubAgentsSettings } from "./SubAgentsSettings"
import { ToolsSettingsFields } from "./ToolsSettingsFields"

export type AgentSettingsFormProps = {
  agent: AgentParamsDto
  agentType: AgentTypeDto
  /** The version the panel edits: the draft, else the newest saved one, read again after a save. */
  version: AgentVersionOutputDto
  /** The newest saved version, which the draft started from: `undefined` for an agent never saved. */
  savedVersion: AgentVersionOutputDto | undefined
  /** Opens the history of the agent's versions, on a revision when one is given. */
  onShowVersions: (revision?: number) => void
  canEdit: boolean
  /** The feature flags of the agent's project, which open some tabs and some settings. */
  featureFlags: string[]
  /** What the person may do on the agent's project. */
  projectPermissions: string[]
  /** The other agents of the project, which the agent can call. */
  otherAgents: SubAgentCandidate[]
  pageActions: SettingsAction[] | undefined
  onClose: () => void
}

const TAB_LABELS = {
  general: msg({
    message: "General",
    comment: "The tab of an agent's name, instructions and greeting",
  }),
  model: msg({ message: "Model", comment: "The tab of the model an agent runs" }),
  sources: msg({
    message: "Sources",
    comment: "The tab of the documents and libraries an agent answers from",
  }),
  tools: msg({ message: "Tools", comment: "The tab of an agent's optional tools" }),
  output: msg({ message: "Output", comment: "The tab of what an extraction agent returns" }),
  mcp: msg({ message: "MCP Servers", comment: "The tab of the MCP servers an agent can use" }),
  subAgents: msg({ message: "Orchestration", comment: "The tab of the agents an agent can call" }),
} satisfies Record<SettingsTab, MessageDescriptor>

/**
 * The agent's settings in the side panel, in tabs. Those a version holds are one form, saved to
 * the draft as the person edits. The others (the name, the MCP servers, the sub-agents)
 * belong to the agent itself: each says that it applies at once. A person who may not
 * change the agent reads them all, with every field off.
 */
export function AgentSettingsForm({
  agent,
  agentType,
  version,
  savedVersion,
  onShowVersions,
  canEdit,
  featureFlags,
  projectPermissions,
  otherAgents,
  pageActions,
  onClose,
}: AgentSettingsFormProps) {
  const { i18n, t } = useLingui()
  const panel = useAgentSettingsPanel()
  const has = (flag: string) => featureFlags.includes(flag)
  const hasPromptVariables = has(PROMPT_VARIABLES_FEATURE_FLAG)
  // What the panel opened with: the form starts from it, and it never follows a later read.
  const [openedWith] = useState(() => formValuesOf(version))
  const { form, state, reason, retry, flush, discard } = useAutosavedSettings(
    agent,
    openedWith,
    canEdit,
    { hasPromptVariables, hasPriorityCalls: has(PRIORITY_CALLS_FEATURE_FLAG) },
  )
  // The panel asks the form where its autosave stands before the form could go away: when it
  // closes, when the page changes, when the history of the versions opens.
  useImperativeHandle(panel.autosaveRef, () => ({
    isSaved: () => state === "saved",
    flush,
    discard,
  }))
  // useQuery: an optional list that opens a tab once it holds something, beside a panel that
  // does not wait for it.
  const { data: projectMcpServers = [] } = useQuery({
    ...mcpServersQueryOptions(agent),
    enabled: has(AGENT_MCP_FEATURE_FLAG),
  })
  const hasEmbeddingModels =
    has(EMBEDDING_MODELS_FEATURE_FLAG) && projectPermissions.includes(DOCUMENT_READ_PERMISSION)
  const mcpServers = mcpServersFor(agentType, projectMcpServers)
  const tabs = settingsTabsOf(agentType, {
    featureFlags,
    hasMcpServers: mcpServers.length > 0,
  })
  // The tab is in the URL, so a link opens the settings on it and it follows the person from
  // one page of the agent to the next.
  const shownTab = shownTabOf(tabs, panel.tab)
  const isDisabled = !canEdit
  const contents = {
    general: () => (
      <div className="flex flex-col gap-6">
        <GeneralSettingsFields
          control={form.control}
          isDisabled={isDisabled}
          hasGreeting={agentType === "conversation"}
          hasPromptVariables={hasPromptVariables}
          comparison={savedVersion ?? { instructions: openedWith.instructions }}
        />
      </div>
    ),
    model: () => (
      <ModelSettingsFields
        form={form}
        project={agent}
        openedWith={openedWith}
        isDisabled={isDisabled}
        hasVoice={agentType === "conversation"}
        hasPriorityCalls={has(PRIORITY_CALLS_FEATURE_FLAG)}
        hasEmbeddingModels={hasEmbeddingModels}
        // Enabling a model embeds every document of the project again.
        canManageEmbeddingModels={
          canEdit && projectPermissions.includes(DOCUMENT_UPDATE_PERMISSION)
        }
        onOpenSources={tabs.includes("sources") ? () => panel.showTab("sources") : undefined}
      />
    ),
    sources: () => (
      <SourcesSettingsFields
        control={form.control}
        project={agent}
        isDisabled={isDisabled}
        onOpenModel={hasEmbeddingModels ? () => panel.showTab("model") : undefined}
      />
    ),
    tools: () => (
      <ToolsSettingsFields
        form={form}
        isDisabled={isDisabled}
        hasMemory={has(AGENT_MEMORY_FEATURE_FLAG)}
      />
    ),
    output: () => <OutputSettingsFields form={form} isDisabled={isDisabled} />,
    mcp: () => (
      <McpServersSettings
        agent={agent}
        servers={mcpServers}
        enabledServerIds={version.mcpServers
          .filter((server) => server.enabled)
          .map((server) => server.id)}
        isDisabled={isDisabled}
      />
    ),
    subAgents: () => (
      <SubAgentsSettings agent={agent} candidates={otherAgents} isDisabled={isDisabled} />
    ),
  } satisfies Record<SettingsTab, () => React.ReactNode>
  const footer = (
    <SettingsPanelFooter
      state={canEdit ? state : null}
      version={version}
      onRetry={retry}
      onShowVersions={onShowVersions}
    />
  )
  const sections = (
    <Tabs
      value={shownTab}
      onValueChange={(next) => {
        const picked = tabs.find((tab) => tab === next)
        if (picked) panel.showTab(picked)
      }}
    >
      <SettingsTabsNav
        tabs={tabs.map((tab) => ({ value: tab, label: i18n._(TAB_LABELS[tab]) }))}
        shownTab={shownTab}
        actions={pageActions}
      />
      {reason ? (
        <p role="alert" className="text-sm text-destructive">
          {reason}
        </p>
      ) : null}
      {tabs.map((tab) => (
        <TabsContent key={tab} value={tab} className="pt-4">
          {contents[tab]()}
        </TabsContent>
      ))}
    </Tabs>
  )
  if (pageActions) {
    return (
      <section aria-label={i18n._(SETTINGS_PANEL_TITLE)} className="@container flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">{i18n._(SETTINGS_PANEL_TITLE)}</h2>
          <div className="flex items-center gap-2">
            {footer}
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label={t`Version history`}
              title={t`Version history`}
              onClick={() => onShowVersions()}
            >
              <HistoryIcon aria-hidden />
            </Button>
          </div>
        </div>
        {sections}
      </section>
    )
  }
  return (
    <SidePanel
      {...openingOf(panel)}
      id={SETTINGS_PANEL_ID}
      title={i18n._(SETTINGS_PANEL_TITLE)}
      description={
        canEdit ? (
          <Trans>Each change is saved to the draft, which the playground runs first.</Trans>
        ) : (
          <Trans>Only the managers of this agent can change its settings.</Trans>
        )
      }
      onClose={onClose}
      footer={footer}
    >
      {sections}
    </SidePanel>
  )
}
