import { VERTEX_LOCATIONS, type VertexLocation } from "@bayes-platform/api-contracts"
import { Badge } from "@bayes-platform/ui/shad/badge"
import { Button } from "@bayes-platform/ui/shad/button"
import { Checkbox } from "@bayes-platform/ui/shad/checkbox"
import { Switch } from "@bayes-platform/ui/shad/switch"
import { Tooltip, TooltipContent, TooltipTrigger } from "@bayes-platform/ui/shad/tooltip"
import { type ColumnDef, getCoreRowModel, useReactTable } from "@tanstack/react-table"
import { RotateCcwIcon } from "lucide-react"
import { useMemo } from "react"
import { DataTable, type DataTableColumnMeta } from "@/common/components/data-table/DataTable"
import { VendorLogo } from "@/common/components/VendorLogo"
import type { ProjectModel } from "../../backoffice.models"

/**
 * The platform models, grouped by vendor as in the Studio's model picker, each with one switch:
 * on when the agents of the workspace can choose it. A model the workspace never set follows the
 * platform: the hosted APIs are on, the self-hosted models and the APIs served outside the EU are
 * off. A Gemini model also lists the zones its agents may run it in: the EU by default. A model
 * the workspace set, even to the platform's own state, keeps its choices until someone resets
 * it: a small reset button ends its row, with a hint that says what it does.
 */
export function ProjectModelsTable({
  models,
  canUpdate,
  onToggle,
  onLocationsChange,
  onReset,
}: {
  models: ProjectModel[]
  canUpdate: boolean
  onToggle: (model: string, enabled: boolean) => void
  onLocationsChange: (model: ProjectModel, locations: VertexLocation[]) => void
  onReset: (model: string) => void
}) {
  // TanStack Table keeps one table instance across renders, so the React Compiler would
  // memoize its row model and show stale rows after a reload.
  "use no memo"
  const columns = useMemo<ColumnDef<ProjectModel>[]>(
    () => [
      {
        accessorKey: "model",
        header: () => "Model",
        meta: { className: "w-full" } satisfies DataTableColumnMeta,
        cell: ({ row }) => (
          <div className="flex items-center gap-3">
            <VendorLogo vendor={row.original.vendor} />
            <div className="flex flex-col">
              <span className="font-medium">{row.original.name}</span>
              <span className="text-xs text-muted-foreground">
                {row.original.vendor} · {row.original.model}
              </span>
            </div>
            {row.original.retirement && <RetirementBadge retirement={row.original.retirement} />}
            {isRunOutsideEu(row.original) && <Badge variant="warning">Outside the EU</Badge>}
            {row.original.selfHosted && <Badge variant="secondary">Self-hosted</Badge>}
          </div>
        ),
      },
      {
        id: "enabled",
        header: () => <span className="whitespace-nowrap">Available to agents</span>,
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <Switch
              checked={row.original.enabled}
              disabled={!canUpdate}
              aria-label={`Make ${row.original.name} available to agents`}
              onCheckedChange={(checked) => onToggle(row.original.model, checked)}
            />
            {/* A fixed width, so the column keeps its size when the word changes. */}
            <span className="w-6 text-sm text-muted-foreground">
              {row.original.enabled ? "On" : "Off"}
            </span>
          </div>
        ),
      },
      {
        id: "locations",
        header: () => "Zones",
        cell: ({ row }) =>
          row.original.locations && (
            <LocationsCell
              model={row.original}
              locations={row.original.locations}
              canUpdate={canUpdate}
              onChange={onLocationsChange}
            />
          ),
      },
      {
        id: "actions",
        header: () => null,
        cell: ({ row }) =>
          canUpdate && (
            // The place of the button is always kept, so the columns do not move when the button
            // comes and goes.
            <div className="size-8">
              {row.original.customized && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      className="text-muted-foreground"
                      aria-label={`Reset ${row.original.name}`}
                      onClick={() => onReset(row.original.model)}
                    >
                      <RotateCcwIcon className="size-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent className="max-w-xs">
                    Reset: remove the choices of this workspace for this model. The model follows
                    the platform again.
                  </TooltipContent>
                </Tooltip>
              )}
            </div>
          ),
      },
    ],
    [canUpdate, onToggle, onLocationsChange, onReset],
  )

  // A new array on each render makes TanStack Table reset its state, which renders again: a loop
  // that freezes the page.
  const sortedModels = useMemo(() => sortByVendor(models), [models])

  const table = useReactTable({
    data: sortedModels,
    columns,
    getCoreRowModel: getCoreRowModel(),
  })

  return (
    <DataTable
      table={table}
      frameless
      empty={<p className="text-center text-muted-foreground">No model</p>}
    />
  )
}

const LOCATION_LABELS: Record<VertexLocation, string> = { eu: "EU", us: "US", global: "Global" }

/** Whether the model can run outside the EU in this workspace: by its provider, or by a zone. */
function isRunOutsideEu(model: ProjectModel): boolean {
  if (model.servedOutsideEu) return true
  return model.locations?.some((location) => location !== "eu") ?? false
}

/** The zones a workspace allows for a Gemini model. At least one stays checked. */
function LocationsCell({
  model,
  locations,
  canUpdate,
  onChange,
}: {
  model: ProjectModel
  locations: VertexLocation[]
  canUpdate: boolean
  onChange: (model: ProjectModel, locations: VertexLocation[]) => void
}) {
  return (
    <div className="flex items-center gap-3 whitespace-nowrap">
      {VERTEX_LOCATIONS.map((location) => {
        const checked = locations.includes(location)
        const id = `location-${model.model}-${location}`
        return (
          <label key={location} htmlFor={id} className="flex items-center gap-1.5 text-sm">
            <Checkbox
              id={id}
              checked={checked}
              disabled={!canUpdate || (checked && locations.length === 1)}
              onCheckedChange={(value) =>
                onChange(
                  model,
                  value === true
                    ? [...locations, location]
                    : locations.filter((current) => current !== location),
                )
              }
            />
            {LOCATION_LABELS[location]}
          </label>
        )
      })}
    </div>
  )
}

/** The models of one vendor together, vendors in the order the platform lists them. */
function sortByVendor(models: ProjectModel[]): ProjectModel[] {
  const vendorOrder = [...new Set(models.map((model) => model.vendor))]
  return [...models].sort(
    (first, second) => vendorOrder.indexOf(first.vendor) - vendorOrder.indexOf(second.vendor),
  )
}

/** When the provider retires the model, past or to come, and the model to move to. */
function RetirementBadge({ retirement }: { retirement: NonNullable<ProjectModel["retirement"]> }) {
  const past = retirement.date < new Date().toISOString().slice(0, 10)
  const date = new Date(retirement.date).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  })
  return (
    <Badge variant="warning" title={`Replace with ${retirement.replacement}`}>
      {past ? "Retired" : "Retires"} on {date}
    </Badge>
  )
}
