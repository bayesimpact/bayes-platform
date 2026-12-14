import { Button, buttonVariants } from "@bayes-platform/app-ui/components/button"
import { ButtonGroup } from "@bayes-platform/app-ui/components/button-group"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@bayes-platform/app-ui/components/dropdown-menu"
import type { AgentParamsDto } from "@bayes-platform/eval-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { Link } from "@tanstack/react-router"
import { cn } from "cn"
import { CopyIcon, EllipsisIcon, PencilIcon, Trash2Icon } from "lucide-react"

export type DatasetRowActionsProps = {
  agent: AgentParamsDto
  /** The dataset of the row: its id, and its name, which names the actions. */
  dataset: { id: string; name: string }
  /** Renames the dataset, for who may; none hides the action. */
  onRename: (() => void) | null
  /** Copies the dataset and its records, for who may; none hides the action. */
  onDuplicate: (() => void) | null
  /** Deletes the dataset, for who may; none hides the action. */
  onDelete: (() => void) | null
}

/**
 * What a row of the datasets offers: Open, grouped with a « ⋯ » menu (More actions) that holds
 * Rename, Duplicate and Delete, for who may.
 */
export function DatasetRowActions({
  agent,
  dataset,
  onRename,
  onDuplicate,
  onDelete,
}: DatasetRowActionsProps) {
  const { t } = useLingui()
  const name = dataset.name
  return (
    <ButtonGroup>
      <Link
        to="/o/$organizationId/p/$projectId/a/$agentId/evaluations/$datasetId"
        params={{ ...agent, datasetId: dataset.id }}
        aria-label={t`Open ${name}`}
        // The group joins its parts by their slot, which a link styled as a button lacks.
        data-slot="button"
        className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
      >
        <Trans comment="Opens a dataset from the list of datasets">Open</Trans>
      </Link>
      {onRename || onDuplicate || onDelete ? (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button variant="outline" size="icon-sm" aria-label={t`More actions on ${name}`} />
            }
          >
            <EllipsisIcon aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {onRename ? (
              <DropdownMenuItem onClick={onRename}>
                <PencilIcon aria-hidden />
                <Trans comment="Renames a dataset">Rename</Trans>
              </DropdownMenuItem>
            ) : null}
            {onDuplicate ? (
              <DropdownMenuItem onClick={onDuplicate}>
                <CopyIcon aria-hidden />
                <Trans comment="Creates a copy of a dataset">Duplicate</Trans>
              </DropdownMenuItem>
            ) : null}
            {onDelete ? (
              <DropdownMenuItem variant="destructive" onClick={onDelete}>
                <Trash2Icon aria-hidden />
                <Trans comment="Deletes a dataset">Delete</Trans>
              </DropdownMenuItem>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </ButtonGroup>
  )
}
