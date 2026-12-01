import { Tabs, TabsContent } from "@bayes-platform/app-ui/components/tabs"
import { SidePanel } from "@bayes-platform/app-ui/compositions/SidePanel"
import {
  AGENT_MCP_FEATURE_FLAG,
  AGENT_MEMORY_FEATURE_FLAG,
  type AgentParamsDto,
  type AgentTypeDto,
  type AgentVersionOutputDto,
  DOCUMENT_UPDATE_PERMISSION,
  EMBEDDING_MODELS_FEATURE_FLAG,
  PRIORITY_CALLS_FEATURE_FLAG,
  PROMPT_VARIABLES_FEATURE_FLAG,
} from "@bayes-platform/studio-contracts"
import type { MessageDescriptor } from "@lingui/core"
import { msg } from "@lingui/core/macro"
import { Trans, useLingui } from "@lingui/react/macro"
import { useQuery } from "@tanstack/react-query"
import { TriangleAlertIcon } from "lucide-react"
import { useImperativeHandle, useState } from "react"
import { useAgentSettingsPanel } from "../agent-settings-panel-context"
import { mcpServersQueryOptions, sessionCategoriesQueryOptions } from "../api/queries"
import { useAutosavedSettings } from "../hooks/use-autosaved-settings"
import { formValuesOf } from "../schemas"
import { mcpServersFor, type SettingsTab, settingsTabsOf, shownTabOf } from "../settings-tabs"
import type { SubAgentCandidate } from "../sub-agents"
import { AgentNameField } from "./AgentNameField"
import { CategoriesSettingsFields } from "./CategoriesSettingsFields"
import { EmbedSettings } from "./EmbedSettings"
import { GeneralSettingsFields } from "./GeneralSettingsFields"
import { McpServersSettings } from "./McpServersSettings"
import { ModelSettingsFields } from "./ModelSettingsFields"
import { OutputSettingsFields } from "./OutputSettingsFields"
import { SettingsPanelFooter } from "./SettingsPanelFooter"
import { SettingsTabsNav } from "./SettingsTabsNav"
import { SourcesSettingsFields } from "./SourcesSettingsFields"
import { SubAgentsSettings } from "./SubAgentsSettings"
import { ToolsSettingsFields } from "./ToolsSettingsFields"

export type AgentSettingsFormProps = {
  agent: AgentParamsDto
  agentType: AgentTypeDto
  agentName: string
  /** The version the panel edits: the draft, else the newest saved one, read again after a save. */
  version: AgentVersionOutputDto
  /** The newest saved version, which the draft started from: `undefined` for an agent never saved. */
  savedVersion: AgentVersionOutputDto | undefined
  /** The version in production, or `undefined` for an agent never saved. */
  productionVersion: AgentVersionOutputDto | undefined
  /** Opens the history of the agent's versions, on a revision when one is given. */
  onShowVersions: (revision?: number) => void
  canEdit: boolean
  /** The feature flags of the agent's project, which open some tabs and some settings. */
  featureFlags: string[]
  /** What the person may do on the agent's project. */
  projectPermissions: string[]
  /** The other agents of the project, which the agent can call. */
  otherAgents: SubAgentCandidate[]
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
  categories: msg({
    message: "Conversation categories",
    comment: "The tab of the categories an agent sorts its conversations in",
  }),
  embed: msg({
    message: "Embed",
    comment: "The tab of how an agent is embedded outside the platform",
  }),
} satisfies Record<SettingsTab, MessageDescriptor>

/**
 * The agent's settings in the side panel, in tabs. Those a version holds are one form, saved to
 * the draft as the person edits. The others (the name, the MCP servers, the sub-agents, the
 * embedding) belong to the agent itself: each says that it applies at once. A person who may not
 * change the agent reads them all, with every field off.
 */
export function AgentSettingsForm({
  agent,
  agentType,
  agentName,
  version,
  savedVersion,
  productionVersion,
  onShowVersions,
  canEdit,
  featureFlags,
  projectPermissions,
  otherAgents,
  onClose,
}: AgentSettingsFormProps) {
  const { i18n } = useLingui()
  const panel = useAgentSettingsPanel()
  // What the panel opened with: the form starts from it, and it never follows a later read.
  const [openedWith] = useState(() => formValuesOf(version))
  const { form, state, refusal, retry, flush, discard } = useAutosavedSettings(
    agent,
    openedWith,
    canEdit,
  )
  // The panel asks the form where its autosave stands before the form could go away: when it
  // closes, when the page changes, when the history of the versions opens.
  useImperativeHandle(panel.autosaveRef, () => ({
    isSaved: () => state === "saved",
    flush,
    discard,
  }))
  const has = (flag: string) => featureFlags.includes(flag)
  // useQuery: optional lists that open a tab once they hold something, beside a panel that
  // does not wait for them.
  const { data: categories = [] } = useQuery({
    ...sessionCategoriesQueryOptions(agent),
    enabled: agentType === "conversation",
  })
  const { data: projectMcpServers = [] } = useQuery({
    ...mcpServersQueryOptions(agent),
    enabled: has(AGENT_MCP_FEATURE_FLAG),
  })
  const mcpServers = mcpServersFor(agentType, projectMcpServers)
  const tabs = settingsTabsOf(agentType, {
    featureFlags,
    hasCategories: categories.length > 0,
    hasMcpServers: mcpServers.length > 0,
  })
  // The tab is in the URL, so a link opens the settings on it and it follows the person from
  // one page of the agent to the next.
  const shownTab = shownTabOf(tabs, panel.tab)
  const isDisabled = !canEdit
  const contents = {
    general: () => (
      <div className="flex flex-col gap-6">
        <AgentNameField agent={agent} agentName={agentName} isDisabled={isDisabled} />
        <GeneralSettingsFields
          control={form.control}
          isDisabled={isDisabled}
          hasGreeting={agentType === "conversation"}
          hasPromptVariables={has(PROMPT_VARIABLES_FEATURE_FLAG)}
          savedVersion={savedVersion}
        />
      </div>
    ),
    model: () => (
      <ModelSettingsFields
        form={form}
        project={agent}
        openedWith={openedWith}
        isDisabled={isDisabled}
        hasPriorityCalls={has(PRIORITY_CALLS_FEATURE_FLAG)}
        hasEmbeddingModels={has(EMBEDDING_MODELS_FEATURE_FLAG)}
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
        onOpenModel={has(EMBEDDING_MODELS_FEATURE_FLAG) ? () => panel.showTab("model") : undefined}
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
    categories: () => (
      <CategoriesSettingsFields
        control={form.control}
        project={agent}
        usedCategoryIds={version.usedProjectAgentSessionCategoryIds}
        isDisabled={isDisabled}
      />
    ),
    embed: () => <EmbedSettings agent={agent} agentName={agentName} isDisabled={isDisabled} />,
  } satisfies Record<SettingsTab, () => React.ReactNode>
  return (
    <SidePanel
      title={<Trans>Agent Settings</Trans>}
      description={
        canEdit ? (
          <Trans>Each change is saved to the draft, which the playground runs first.</Trans>
        ) : (
          <Trans>Only the managers of this agent can change its settings.</Trans>
        )
      }
      onClose={onClose}
      footer={
        <SettingsPanelFooter
          state={canEdit ? state : null}
          version={version}
          production={productionVersion}
          onRetry={retry}
          onShowVersions={onShowVersions}
        />
      }
    >
      <Tabs
        value={shownTab}
        onValueChange={(next) => {
          const picked = tabs.find((tab) => tab === next)
          if (picked) panel.showTab(picked)
        }}
      >
        <SettingsTabsNav
          tabs={tabs.map((tab) => ({ value: tab, label: i18n._(TAB_LABELS[tab]) }))}
        />
        <div className="flex flex-col gap-3 pt-4 empty:hidden">
          {/* Why the API refused the save, right above the fields it concerns. */}
          {state === "unsaved" && refusal ? (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-lg border border-destructive/30 px-4 py-3 text-sm text-destructive"
            >
              <TriangleAlertIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
              <div className="flex flex-col gap-1">
                <p className="font-medium">
                  <Trans>This change could not be saved</Trans>
                </p>
                <p className="break-words">{refusal}</p>
              </div>
            </div>
          ) : null}
        </div>
        {tabs.map((tab) => (
          <TabsContent key={tab} value={tab} className="pt-4">
            {contents[tab]()}
          </TabsContent>
        ))}
      </Tabs>
    </SidePanel>
  )
}
