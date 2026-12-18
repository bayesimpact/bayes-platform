import { Badge } from "@bayes-platform/ui/shad/badge"
import { Button } from "@bayes-platform/ui/shad/button"
import { Switch } from "@bayes-platform/ui/shad/switch"
import { Tooltip, TooltipContent, TooltipTrigger } from "@bayes-platform/ui/shad/tooltip"
import { type ColumnDef, getCoreRowModel, useReactTable } from "@tanstack/react-table"
import { RotateCcwIcon } from "lucide-react"
import { useMemo } from "react"
import { DataTable, type DataTableColumnMeta } from "@/common/components/data-table/DataTable"
import { VendorLogo } from "@/common/components/VendorLogo"
import type { ProjectSpeechModel } from "../../backoffice.models"

/**
 * The speech models of the platform for one task, each with one switch: on when the agents of
 * the workspace can choose it. A speech model takes no zone. When the platform has no server for
 * a model, a badge says so: it can still be turned on, but only a model the workspace adds can
 * then run the task.
 */
export function SpeechModelsTable({
  models,
  canUpdate,
  onToggle,
  onReset,
}: {
  models: ProjectSpeechModel[]
  canUpdate: boolean
  onToggle: (model: string, enabled: boolean) => void
  onReset: (model: string) => void
}) {
  // TanStack Table keeps one table instance across renders, so the React Compiler would
  // memoize its row model and show stale rows after a reload.
  "use no memo"
  const columns = useMemo<ColumnDef<ProjectSpeechModel>[]>(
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
            {!row.original.hasPlatformServer && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Badge variant="warning">No platform server</Badge>
                </TooltipTrigger>
                <TooltipContent className="max-w-xs">
                  The platform has no server for this model. It can still be turned on, but only a
                  model this workspace adds on its own server can then do the task.
                </TooltipContent>
              </Tooltip>
            )}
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
                    Reset: remove the choice of this workspace for this model. The model follows the
                    platform again.
                  </TooltipContent>
                </Tooltip>
              )}
            </div>
          ),
      },
    ],
    [canUpdate, onToggle, onReset],
  )

  const table = useReactTable({ data: models, columns, getCoreRowModel: getCoreRowModel() })

  return (
    <DataTable
      table={table}
      frameless
      empty={<p className="text-center text-muted-foreground">No model</p>}
    />
  )
}
