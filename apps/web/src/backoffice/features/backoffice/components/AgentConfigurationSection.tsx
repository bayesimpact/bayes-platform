import { DocumentsRagMode } from "@bayes-platform/api-contracts"
import { Badge } from "@bayes-platform/ui/shad/badge"
import { CheckIcon } from "lucide-react"
import type { ReactNode } from "react"
import type { BackofficeAgentConfiguration } from "../backoffice.models"
import { AgentModelLogo } from "./AgentModelLogo"
import { agentModelLabel } from "./agent-model-label"

const INTEGRATION_LABELS = { widget: "Widget", api: "API" } as const

/** How the agent is set up: what the agents list sums up as a check or a dash. */
export function AgentConfigurationSection({
  configuration,
}: {
  configuration: BackofficeAgentConfiguration
}) {
  const { settings } = configuration
  return (
    <div className="border rounded-lg overflow-hidden">
      <div className="bg-muted/50 px-4 py-2 border-b">
        <h3 className="text-sm font-medium text-muted-foreground">Configuration</h3>
      </div>
      <dl className="-mb-px grid md:grid-cols-2">
        <Row label="Published">
          {configuration.isPublished ? (
            <Check label="Published" />
          ) : (
            <Muted>No revision in production</Muted>
          )}
        </Row>
        <Row label="Type">
          {configuration.type === "extraction" ? "Extraction" : "Conversation"}
        </Row>
        <Row label="Model">
          {settings ? (
            <span className="flex items-baseline gap-2 [&>svg]:self-center">
              <AgentModelLogo model={settings} />
              <span>{agentModelLabel(settings)}</span>
            </span>
          ) : (
            <Muted>No revision</Muted>
          )}
        </Row>
        <Row label="Document search">
          {settings ? <DocumentSearch settings={settings} /> : <Muted>No revision</Muted>}
        </Row>
        <Row label="MCP servers">
          <Names names={configuration.mcpServerNames} emptyText="None" />
        </Row>
        <Row label="Integration">
          {configuration.integrationMode ? (
            INTEGRATION_LABELS[configuration.integrationMode]
          ) : (
            <Muted>Off</Muted>
          )}
        </Row>
        <Row label="Public page">
          {configuration.isPublicPageEnabled ? (
            <Check label="Public page on" />
          ) : (
            <Muted>Off</Muted>
          )}
        </Row>
      </dl>
    </div>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[9rem_1fr] items-baseline gap-4 border-b px-4 py-3 md:odd:border-r">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  )
}

/** The same check as in the agents list. */
function Check({ label }: { label: string }) {
  return (
    <CheckIcon
      className="size-4 self-center text-green-700 dark:text-green-400"
      aria-label={label}
    />
  )
}

function Muted({ children }: { children: ReactNode }) {
  return <span className="text-muted-foreground">{children}</span>
}

function Names({ names, emptyText }: { names: string[]; emptyText: string }) {
  if (names.length === 0) return <Muted>{emptyText}</Muted>
  return (
    <span className="flex flex-wrap gap-1.5">
      {names.map((name) => (
        <Badge key={name} variant="secondary">
          {name}
        </Badge>
      ))}
    </span>
  )
}

function DocumentSearch({
  settings,
}: {
  settings: NonNullable<BackofficeAgentConfiguration["settings"]>
}) {
  if (settings.documentsRagMode === DocumentsRagMode.None) return <Muted>Off</Muted>
  if (settings.documentsRagMode === DocumentsRagMode.All) return "All documents"
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      Documents with these tags:
      <Names names={settings.documentTagNames} emptyText="no tag" />
    </span>
  )
}
