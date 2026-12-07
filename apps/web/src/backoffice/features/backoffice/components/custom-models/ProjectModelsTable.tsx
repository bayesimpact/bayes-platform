import { VERTEX_LOCATIONS, type VertexLocation } from "@bayes-platform/api-contracts"
import { Badge } from "@bayes-platform/ui/shad/badge"
import { Button } from "@bayes-platform/ui/shad/button"
import { Checkbox } from "@bayes-platform/ui/shad/checkbox"
import { Switch } from "@bayes-platform/ui/shad/switch"
import { type ColumnDef, getCoreRowModel, useReactTable } from "@tanstack/react-table"
import { RotateCcwIcon } from "lucide-react"
import { useMemo } from "react"
import { DataTable, type DataTableColumnMeta } from "@/common/components/data-table/DataTable"
import type { ProjectModel } from "../../backoffice.models"

/**
 * The platform models, grouped by vendor as in the Studio's model picker, each turned on or off
 * for one workspace. A model the workspace never
 * set follows the default: the hosted APIs are on, the self-hosted models and the APIs served
 * outside the EU are off. A Gemini model also lists the zones its agents may run it in: the EU
 * by default.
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
          <div className="flex items-center gap-2">
            <VendorMark vendor={row.original.vendor} />
            <div className="flex flex-col">
              <span className="font-medium">{row.original.name}</span>
              <span className="text-xs text-muted-foreground">{row.original.model}</span>
            </div>
            {row.original.retirement && <RetirementBadge retirement={row.original.retirement} />}
            {isRunOutsideEu(row.original) && <Badge variant="warning">Outside the EU</Badge>}
            {row.original.selfHosted && <Badge variant="secondary">Self-hosted</Badge>}
          </div>
        ),
      },
      {
        accessorKey: "vendor",
        header: () => "Vendor",
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-muted-foreground">{row.original.vendor}</span>
        ),
      },
      {
        id: "enabled",
        header: () => "Offered",
        cell: ({ row }) => (
          <div className="flex items-center gap-2 whitespace-nowrap">
            <Switch
              checked={row.original.enabled}
              disabled={!canUpdate}
              aria-label={`Offer ${row.original.model}`}
              onCheckedChange={(checked) => onToggle(row.original.model, checked)}
            />
            <span className="text-xs text-muted-foreground">
              {row.original.customized ? "Set here" : "Default"}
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
            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={!row.original.customized}
                onClick={() => onReset(row.original.model)}
              >
                <RotateCcwIcon className="size-4" />
                Default
              </Button>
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

/** The first letter of the vendor, as in the Studio's model picker. */
function VendorMark({ vendor }: { vendor: string }) {
  return (
    <span className="flex size-5 shrink-0 items-center justify-center rounded-md bg-muted text-[10px] font-semibold text-muted-foreground">
      {vendor.charAt(0).toUpperCase()}
    </span>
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
