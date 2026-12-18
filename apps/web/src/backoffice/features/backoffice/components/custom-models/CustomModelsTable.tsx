import type {
  CreateBackofficeCustomModelRequestDto,
  UpdateBackofficeCustomModelRequestDto,
} from "@bayes-platform/api-contracts"
import { Badge } from "@bayes-platform/ui/shad/badge"
import { Button } from "@bayes-platform/ui/shad/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@bayes-platform/ui/shad/empty"
import { type ColumnDef, getCoreRowModel, useReactTable } from "@tanstack/react-table"
import { PencilIcon, PlusIcon, ServerIcon, Trash2Icon } from "lucide-react"
import { useMemo, useState } from "react"
import { ConfirmDialog } from "@/common/components/ConfirmDialog"
import { DataTable, type DataTableColumnMeta } from "@/common/components/data-table/DataTable"
import { VendorLogo } from "@/common/components/VendorLogo"
import type { CustomModel, CustomModelType } from "../../backoffice.models"
import { CreateCustomModelDialog } from "./CreateCustomModelDialog"
import { ModelsPanel } from "./ModelsPanel"
import { UpdateCustomModelDialog } from "./UpdateCustomModelDialog"

type DialogState = { kind: "closed" } | { kind: "create" } | { kind: "edit"; model: CustomModel }

/** Whether the panel lists the models that write replies, or the speech models. */
export type CustomModelKind = "text" | "speech"

const COPY: Record<
  CustomModelKind,
  { title: string; description: string; add: string; emptyTitle: string; emptyDescription: string }
> = {
  text: {
    title: "Custom models",
    description:
      "Models that run on this workspace's own servers. Conversations with a custom model are sent to its server.",
    add: "Add a custom model",
    emptyTitle: "No custom model",
    emptyDescription:
      "The agents of this workspace choose among the platform models. A custom model lets them use a model that runs on a server of the workspace.",
  },
  speech: {
    title: "Speech models on the workspace's servers",
    description:
      "Transcription and speech synthesis models that run on this workspace's own servers. The recordings and the replies to read aloud are sent to their server.",
    add: "Add a speech model",
    emptyTitle: "No speech model of its own",
    emptyDescription:
      "The agents of this workspace use the speech models of the platform. A speech model of its own lets them transcribe or read aloud on a server of the workspace.",
  },
}

const TASK_LABELS: Record<string, string> = {
  transcription: "Transcription",
  synthesis: "Speech synthesis",
}

/**
 * The panel of the custom models of a workspace, for text or for speech: each is a platform model
 * on a server of the workspace, offered as one more line in the model list of its agents. The
 * button that adds one sits in the panel's header. Without a model, an empty state says what a
 * custom model is for.
 */
export function CustomModelsTable({
  kind,
  customModels,
  types,
  canUpdate,
  onCreate,
  onUpdate,
  onDelete,
}: {
  kind: CustomModelKind
  customModels: CustomModel[]
  types: CustomModelType[]
  canUpdate: boolean
  onCreate: (input: CreateBackofficeCustomModelRequestDto) => Promise<boolean>
  onUpdate: (id: string, input: UpdateBackofficeCustomModelRequestDto) => Promise<boolean>
  onDelete: (id: string) => void
}) {
  // TanStack Table keeps one table instance across renders, so the React Compiler would
  // memoize its row model and show stale rows after a reload.
  "use no memo"
  const [dialog, setDialog] = useState<DialogState>({ kind: "closed" })
  const [modelToDelete, setModelToDelete] = useState<CustomModel | null>(null)

  const columns = useMemo<ColumnDef<CustomModel>[]>(
    () => [
      {
        accessorKey: "name",
        header: () => "Model",
        cell: ({ row }) => (
          <div className="flex min-w-48 items-center gap-3">
            <VendorLogo vendor={row.original.vendor} />
            <div className="flex flex-col">
              <span className="font-medium">{row.original.name}</span>
              <span className="text-xs text-muted-foreground">
                {row.original.vendor} · {row.original.baseModel}
                {row.original.task && ` · ${TASK_LABELS[row.original.task] ?? row.original.task}`}
              </span>
            </div>
          </div>
        ),
      },
      {
        id: "server",
        header: () => "Server",
        meta: { className: "w-full" } satisfies DataTableColumnMeta,
        cell: ({ row }) => (
          <div className="flex flex-col gap-0.5 whitespace-normal">
            <span className="text-sm break-all">{row.original.baseUrl}</span>
            <span className="text-xs text-muted-foreground">
              {row.original.hasApiKey ? "With an API key" : "No API key"}
              {row.original.servedModelName ? ` · served as ${row.original.servedModelName}` : ""}
            </span>
          </div>
        ),
      },
      {
        id: "agents",
        header: () => "Used by",
        cell: ({ row }) => (
          <span className="text-sm text-muted-foreground whitespace-nowrap">
            {row.original.agentCount === 0
              ? "No agent"
              : `${row.original.agentCount} agent${row.original.agentCount > 1 ? "s" : ""}`}
          </span>
        ),
      },
      {
        id: "actions",
        header: () => null,
        cell: ({ row }) =>
          canUpdate && (
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setDialog({ kind: "edit", model: row.original })}
              >
                <PencilIcon className="size-4" />
                Edit
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={row.original.agentCount > 0}
                title={
                  row.original.agentCount > 0
                    ? "Agents use this model: switch them to another model first."
                    : undefined
                }
                onClick={() => setModelToDelete(row.original)}
              >
                <Trash2Icon className="size-4" />
                Delete
              </Button>
            </div>
          ),
      },
    ],
    [canUpdate],
  )

  const table = useReactTable({ data: customModels, columns, getCoreRowModel: getCoreRowModel() })
  const copy = COPY[kind]

  return (
    <ModelsPanel
      title={copy.title}
      count={
        customModels.length > 0 && (
          <Badge variant="outline" className="bg-background tabular-nums">
            {customModels.length}
          </Badge>
        )
      }
      description={copy.description}
      action={
        canUpdate && (
          <Button
            type="button"
            size="sm"
            className="shrink-0"
            onClick={() => setDialog({ kind: "create" })}
          >
            <PlusIcon className="size-4" />
            {copy.add}
          </Button>
        )
      }
    >
      {customModels.length === 0 ? (
        // Without a model there is nothing to list: the empty state takes the place of the table.
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ServerIcon />
            </EmptyMedia>
            <EmptyTitle>{copy.emptyTitle}</EmptyTitle>
            <EmptyDescription>{copy.emptyDescription}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <DataTable table={table} frameless empty={null} />
      )}
      {dialog.kind === "create" && (
        <CreateCustomModelDialog
          kind={kind}
          types={types}
          onCreate={onCreate}
          onClose={() => setDialog({ kind: "closed" })}
        />
      )}
      {dialog.kind === "edit" && (
        <UpdateCustomModelDialog
          kind={kind}
          customModel={dialog.model}
          types={types}
          onUpdate={(input) => onUpdate(dialog.model.id, input)}
          onClose={() => setDialog({ kind: "closed" })}
        />
      )}
      <ConfirmDialog
        open={modelToDelete !== null}
        title={`Delete "${modelToDelete?.name ?? ""}"?`}
        description="It leaves the model list of the agents. Its server and key are forgotten."
        confirmLabel="Delete"
        onConfirm={() => {
          if (modelToDelete) onDelete(modelToDelete.id)
          setModelToDelete(null)
        }}
        onCancel={() => setModelToDelete(null)}
      />
    </ModelsPanel>
  )
}
