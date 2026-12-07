import {
  type AgentModel,
  AgentModelDisplayNames,
  DocumentsRagMode,
} from "@bayes-platform/api-contracts"
import { Badge } from "@bayes-platform/ui/shad/badge"
import { Button } from "@bayes-platform/ui/shad/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@bayes-platform/ui/shad/select"
import { type ColumnDef, getCoreRowModel, useReactTable } from "@tanstack/react-table"
import { XIcon } from "lucide-react"
import { useEffect, useMemo, useRef, useState } from "react"
import { useNavigate } from "react-router-dom"
import { BackofficeAgentRoutes } from "@/backoffice/routes/helpers"
import { DataTable } from "@/common/components/data-table/DataTable"
import { DEFAULT_PAGE_SIZE, PaginationControls } from "@/common/components/shared/RecordTableParts"
import { useMount } from "@/common/hooks/use-mount"
import { useValue } from "@/common/hooks/use-value"
import { AsyncRoute } from "@/common/routes/AsyncRoute"
import { useAppDispatch, useAppSelector } from "@/common/store/hooks"
import type {
  BackofficeAgentListFilters,
  BackofficeAgentListItem,
  BackofficeAgentModel,
  BackofficeAgentModelOption,
} from "../backoffice.models"
import { selectBackofficeAgents, selectBackofficeAgentsQuery } from "../backoffice.selectors"
import { backofficeActions } from "../backoffice.slice"
import { SearchField } from "./BackofficeTable"

/** The value of a filter's first option, which does not filter. */
const ANY = "any"

const DOCUMENT_SEARCH_LABELS = {
  [DocumentsRagMode.All]: "All documents",
  [DocumentsRagMode.Tags]: "By tags",
  [DocumentsRagMode.None]: "Off",
} as const satisfies Record<DocumentsRagMode, string>

const MAX_MCP_SERVER_BADGES = 2

function modelName(model: AgentModel): string {
  return AgentModelDisplayNames[model] ?? model
}

/** A workspace model shows its own name, and the platform model it is a type of beside it. */
function agentModelLabel({ model, customModelName }: BackofficeAgentModel): string {
  return customModelName ? `${customModelName} (${modelName(model)})` : modelName(model)
}

function modelFilterValue({
  model,
  customModelId,
}: Pick<BackofficeAgentModel, "model" | "customModelId">): string {
  return customModelId ? `custom:${customModelId}` : `platform:${model}`
}

export function AgentsPanel() {
  const agents = useAppSelector(selectBackofficeAgents)

  useMount({
    actions: {
      mount: backofficeActions.agentsPanelMount,
      unmount: backofficeActions.agentsPanelUnmount,
    },
  })

  return (
    <AsyncRoute data={[agents]}>
      <WithData />
    </AsyncRoute>
  )
}

function WithData() {
  // TanStack Table keeps one table instance across renders, so the React Compiler would
  // memoize its row model and show stale rows after a search or a page change.
  "use no memo"
  const agents = useValue(selectBackofficeAgents)
  const dispatch = useAppDispatch()
  const navigate = useNavigate()
  const query = useAppSelector(selectBackofficeAgentsQuery)
  const [searchInput, setSearchInput] = useState(query.search)
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (searchInput === query.search) return
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current)
    debounceTimerRef.current = setTimeout(() => {
      dispatch(
        backofficeActions.listAgents({
          page: 0,
          limit: query.limit,
          search: searchInput,
          filters: query.filters,
        }),
      )
    }, 300)
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current)
    }
  }, [searchInput, query.search, query.limit, query.filters, dispatch])

  const columns = useMemo<ColumnDef<BackofficeAgentListItem>[]>(
    () => [
      {
        accessorKey: "name",
        header: () => "Agent",
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <span className="font-medium">{row.original.name}</span>
            {row.original.type === "extraction" && <Badge variant="outline">Extraction</Badge>}
          </div>
        ),
      },
      {
        accessorKey: "projectName",
        header: () => "Project",
        cell: ({ row }) => (
          <span className="text-sm text-muted-foreground">{row.original.projectName}</span>
        ),
      },
      {
        id: "publication",
        header: () => "Status",
        cell: ({ row }) =>
          row.original.isPublished ? (
            <Badge variant="success">Published</Badge>
          ) : (
            <Badge variant="outline" className="text-muted-foreground">
              Not published
            </Badge>
          ),
      },
      {
        id: "model",
        header: () => "Model",
        cell: ({ row }) =>
          row.original.settings ? (
            <span className="text-sm">{agentModelLabel(row.original.settings)}</span>
          ) : (
            <Dash />
          ),
      },
      {
        id: "documentSearch",
        header: () => "Document search",
        cell: ({ row }) =>
          row.original.settings ? (
            <span className="text-sm">
              {DOCUMENT_SEARCH_LABELS[row.original.settings.documentsRagMode]}
            </span>
          ) : (
            <Dash />
          ),
      },
      {
        id: "mcpServers",
        header: () => "MCP servers",
        cell: ({ row }) => <McpServersCell serverNames={row.original.mcpServerNames} />,
      },
      {
        id: "integration",
        header: () => "Integration",
        cell: ({ row }) => <IntegrationCell agent={row.original} />,
      },
    ],
    [],
  )

  const pageSize = agents.limit || DEFAULT_PAGE_SIZE
  const pageCount = Math.max(1, Math.ceil(agents.total / pageSize))

  const table = useReactTable({
    data: agents.agents,
    columns,
    manualPagination: true,
    pageCount,
    rowCount: agents.total,
    getCoreRowModel: getCoreRowModel(),
  })

  const listWith = ({ page, filters }: { page: number; filters: BackofficeAgentListFilters }) => {
    dispatch(backofficeActions.listAgents({ page, limit: pageSize, search: query.search, filters }))
  }

  const hasFilters = Object.values(query.filters).some(Boolean)

  const handleRowClick = (agentId: string) => {
    navigate(BackofficeAgentRoutes.agent.build({ agentId }))
  }

  return (
    <>
      <div className="flex flex-col gap-3 border-b p-4">
        <SearchField
          value={searchInput}
          onChange={setSearchInput}
          placeholder="Search by name or UUID…"
        />
        <AgentFilters
          filters={query.filters}
          modelOptions={agents.modelOptions}
          onChange={(filters) => listWith({ page: 0, filters })}
        />
      </div>
      <div className="p-4">
        <DataTable
          table={table}
          onRowClick={(agent) => handleRowClick(agent.id)}
          empty={
            <p className="py-8 text-center text-muted-foreground">
              {hasFilters ? "No agent matches these filters" : "No results"}
            </p>
          }
        />
        {agents.total > 0 && (
          <PaginationControls
            pageIndex={agents.page}
            pageCount={pageCount}
            total={agents.total}
            onPageChange={(page) => listWith({ page, filters: query.filters })}
          />
        )}
      </div>
    </>
  )
}

function Dash() {
  return <span className="text-sm text-muted-foreground">–</span>
}

function McpServersCell({ serverNames }: { serverNames: string[] }) {
  if (serverNames.length === 0) return <Dash />
  const shownNames = serverNames.slice(0, MAX_MCP_SERVER_BADGES)
  const hiddenNames = serverNames.slice(MAX_MCP_SERVER_BADGES)
  return (
    <div className="flex flex-wrap items-center gap-1">
      {shownNames.map((serverName) => (
        <Badge key={serverName} variant="outline">
          {serverName}
        </Badge>
      ))}
      {hiddenNames.length > 0 && (
        <span className="text-xs text-muted-foreground" title={hiddenNames.join(", ")}>
          +{hiddenNames.length}
        </span>
      )}
    </div>
  )
}

function IntegrationCell({ agent }: { agent: BackofficeAgentListItem }) {
  if (!agent.embedMode && !agent.isPublicPageEnabled) return <Dash />
  return (
    <div className="flex flex-wrap items-center gap-1">
      {agent.embedMode && (
        <Badge variant="outline">{agent.embedMode === "api" ? "API" : "Widget"}</Badge>
      )}
      {agent.isPublicPageEnabled && <Badge variant="outline">Public page</Badge>}
    </div>
  )
}

function AgentFilters({
  filters,
  modelOptions,
  onChange,
}: {
  filters: BackofficeAgentListFilters
  modelOptions: BackofficeAgentModelOption[]
  onChange: (filters: BackofficeAgentListFilters) => void
}) {
  const hasFilters = Object.values(filters).some(Boolean)
  const selectedModel = modelOptions.find((option) =>
    filters.customModelId
      ? option.customModelId === filters.customModelId
      : !option.customModelId && option.model === filters.model,
  )
  const modelValue = selectedModel ? modelFilterValue(selectedModel) : undefined

  const handleModelChange = (value: string | undefined) => {
    const option = modelOptions.find((candidate) => modelFilterValue(candidate) === value)
    onChange({
      ...filters,
      model: option && !option.customModelId ? option.model : undefined,
      customModelId: option?.customModelId ?? undefined,
    })
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <FilterSelect
        label="Status"
        value={filters.publication}
        options={[
          { value: "published", label: "Published" },
          { value: "unpublished", label: "Not published" },
        ]}
        onChange={(publication) => onChange({ ...filters, publication })}
      />
      <FilterSelect
        label="Type"
        value={filters.type}
        options={[
          { value: "conversation", label: "Conversation" },
          { value: "extraction", label: "Extraction" },
        ]}
        onChange={(type) => onChange({ ...filters, type })}
      />
      <FilterSelect
        label="Model"
        value={modelValue}
        options={modelOptions.map((option) => ({
          value: modelFilterValue(option),
          label: `${agentModelLabel(option)} · ${option.agentCount}`,
        }))}
        onChange={handleModelChange}
      />
      <FilterSelect
        label="Document search"
        value={filters.ragMode}
        options={Object.values(DocumentsRagMode).map((ragMode) => ({
          value: ragMode,
          label: DOCUMENT_SEARCH_LABELS[ragMode],
        }))}
        onChange={(ragMode) => onChange({ ...filters, ragMode })}
      />
      <FilterSelect
        label="MCP servers"
        value={filters.mcp}
        options={[
          { value: "with", label: "At least one" },
          { value: "without", label: "None" },
        ]}
        onChange={(mcp) => onChange({ ...filters, mcp })}
      />
      <FilterSelect
        label="Integration"
        value={filters.embed}
        options={[
          { value: "embed", label: "Widget or API" },
          { value: "public-page", label: "Public page" },
          { value: "none", label: "None" },
        ]}
        onChange={(embed) => onChange({ ...filters, embed })}
      />
      {hasFilters && (
        <Button variant="ghost" size="sm" onClick={() => onChange({})}>
          <XIcon className="size-4" />
          Clear filters
        </Button>
      )}
    </div>
  )
}

/** A filter of the list: its first option, the label alone, does not filter. */
function FilterSelect<TValue extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: TValue | undefined
  options: { value: TValue; label: string }[]
  onChange: (value: TValue | undefined) => void
}) {
  return (
    <Select
      value={value ?? ANY}
      onValueChange={(next) => onChange(next === ANY ? undefined : (next as TValue))}
    >
      <SelectTrigger size="sm" aria-label={label} className={value ? "border-primary" : undefined}>
        {value ? (
          <span>
            <span className="text-muted-foreground">{label}: </span>
            <SelectValue />
          </span>
        ) : (
          <span className="text-muted-foreground">{label}</span>
        )}
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ANY}>Any</SelectItem>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
