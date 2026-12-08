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
import { CheckIcon, XIcon } from "lucide-react"
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react"
import { useNavigate } from "react-router-dom"
import { BackofficeAgentRoutes } from "@/backoffice/routes/helpers"
import { DataTable } from "@/common/components/data-table/DataTable"
import { DEFAULT_PAGE_SIZE, PaginationControls } from "@/common/components/shared/RecordTableParts"
import { VendorLogo } from "@/common/components/VendorLogo"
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
import { agentModelLabel, agentModelVendor } from "./agent-model-label"
import { SearchField } from "./BackofficeTable"

/** The value of a filter's first option, which does not filter. */
const ANY = "any"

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
        header: () => "Published",
        cell: ({ row }) => <YesCell isYes={row.original.isPublished} label="Published" />,
      },
      {
        id: "model",
        header: () => "Model",
        cell: ({ row }) =>
          row.original.settings ? <ModelCell model={row.original.settings} /> : <Dash />,
      },
      {
        id: "documentSearch",
        header: () => "Document search",
        cell: ({ row }) => (
          <YesCell
            isYes={row.original.settings?.hasDocumentSearch ?? false}
            label="Document search enabled"
          />
        ),
      },
      {
        id: "mcpServers",
        header: () => "MCP servers",
        cell: ({ row }) => <YesCell isYes={row.original.hasMcpServers} label="Has MCP servers" />,
      },
      {
        id: "integration",
        header: () => "Integration",
        cell: ({ row }) => (
          <YesCell isYes={row.original.hasIntegration} label="Integration enabled" />
        ),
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
      <div className="flex flex-wrap items-center gap-2 border-b p-4">
        <div className="w-52 shrink-0">
          <SearchField
            value={searchInput}
            onChange={setSearchInput}
            placeholder="Search by name or UUID…"
          />
        </div>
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
            language="en"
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

/** A model's name, with the logo of its vendor when the vendor is known. */
function ModelCell({ model }: { model: BackofficeAgentModel }) {
  return (
    <div className="flex items-center gap-2">
      <ModelLogo model={model} />
      <span className="text-sm text-muted-foreground">{agentModelLabel(model)}</span>
    </div>
  )
}

function ModelLogo({ model }: { model: BackofficeAgentModel }) {
  const vendor = agentModelVendor(model)
  return vendor ? <VendorLogo vendor={vendor} className="size-4 text-foreground" /> : null
}

/** A yes or a dash: the agent's page has the detail. */
function YesCell({ isYes, label }: { isYes: boolean; label: string }) {
  if (!isYes) return <Dash />
  return <CheckIcon className="size-4 text-green-700 dark:text-green-400" aria-label={label} />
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
    <>
      <FilterSelect
        label="Published"
        value={filters.publication}
        options={[
          { value: "published", label: "Yes" },
          { value: "unpublished", label: "No" },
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
          icon: <ModelLogo model={option} />,
        }))}
        onChange={handleModelChange}
      />
      <FilterSelect
        label="Documents"
        value={filters.documentSearch}
        options={[
          { value: "with", label: "Enabled" },
          { value: "without", label: "Not enabled" },
        ]}
        onChange={(documentSearch) => onChange({ ...filters, documentSearch })}
      />
      <FilterSelect
        label="MCP"
        value={filters.mcp}
        options={[
          { value: "with", label: "Yes" },
          { value: "without", label: "No" },
        ]}
        onChange={(mcp) => onChange({ ...filters, mcp })}
      />
      <FilterSelect
        label="Integration"
        value={filters.integration}
        options={[
          { value: "with", label: "Enabled" },
          { value: "without", label: "Not enabled" },
        ]}
        onChange={(integration) => onChange({ ...filters, integration })}
      />
      {hasFilters && (
        <Button variant="ghost" size="sm" onClick={() => onChange({})}>
          <XIcon className="size-4" />
          Clear filters
        </Button>
      )}
    </>
  )
}

/** A filter of the list: its first option, the label alone, does not filter. An option can have an icon. */
function FilterSelect<TValue extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: TValue | undefined
  options: { value: TValue; label: string; icon?: ReactNode }[]
  onChange: (value: TValue | undefined) => void
}) {
  const selected = options.find((option) => option.value === value)
  return (
    <Select
      value={value ?? ANY}
      onValueChange={(next) => onChange(next === ANY ? undefined : (next as TValue))}
    >
      <SelectTrigger size="sm" aria-label={label} className={value ? "border-primary" : undefined}>
        <SelectValue>
          {selected ? (
            <span className="flex items-center whitespace-pre">
              <span className="text-muted-foreground">{label}: </span>
              {selected.icon && <span className="mr-1.5">{selected.icon}</span>}
              {selected.label}
            </span>
          ) : (
            <span className="text-muted-foreground">{label}</span>
          )}
        </SelectValue>
      </SelectTrigger>
      <SelectContent position="popper" align="start">
        <SelectItem value={ANY}>Any</SelectItem>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.icon}
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
