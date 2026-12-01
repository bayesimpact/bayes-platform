import { Button } from "@bayes-platform/app-ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@bayes-platform/app-ui/components/dropdown-menu"
import { AGENT_CREATE_PERMISSION } from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { useNavigate } from "@tanstack/react-router"
import { CopyIcon, EllipsisIcon, PlusIcon, Trash2Icon } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { ConfirmDialog } from "@/components/shared/ConfirmDialog"
import { useDeleteAgent } from "../api/mutations"
import { agentPathParams } from "../find-agent"
import { forgetLastAgent } from "../last-agent"
import { canUpdateAgent, type StudioAgent } from "../studio-agents"
import { CreateAgentDialog } from "./CreateAgentDialog"
import { DuplicateAgentDialog } from "./DuplicateAgentDialog"

export type AgentMoreActionsProps = {
  agent: StudioAgent
}

/**
 * The "More" menu of an agent's pages: the actions used less often, as the Studio of apps/web
 * keeps them out of the page's first row. A person who may create agents in the project adds
 * one; the agent's managers duplicate it, when they may also create agents, and delete it. A
 * person with none of these gets no menu.
 */
export function AgentMoreActions({ agent }: AgentMoreActionsProps) {
  const { t } = useLingui()
  const navigate = useNavigate()
  const remove = useDeleteAgent(agentPathParams(agent))
  const [openDialog, setOpenDialog] = useState<"create" | "duplicate" | "delete" | null>(null)
  const closeDialog = () => setOpenDialog(null)
  const canCreate = agent.project.permissions.includes(AGENT_CREATE_PERMISSION)
  const canManage = canUpdateAgent(agent)
  const name = agent.name
  if (!canCreate && !canManage) return null

  const handleDelete = () =>
    remove.mutate(undefined, {
      onSuccess: () => {
        toast.success(t`Agent deleted successfully`)
        closeDialog()
        forgetLastAgent()
        // The home opens another agent of the person, or says that none is left.
        void navigate({ to: "/", replace: true })
      },
      onError: () => toast.error(t`Agent deletion failed`),
    })

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={<Button type="button" variant="outline" size="icon-sm" aria-label={t`More`} />}
        >
          <EllipsisIcon aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {canCreate ? (
            <DropdownMenuItem onClick={() => setOpenDialog("create")}>
              <PlusIcon aria-hidden />
              <Trans>New Agent</Trans>
            </DropdownMenuItem>
          ) : null}
          {canCreate && canManage ? (
            <DropdownMenuItem onClick={() => setOpenDialog("duplicate")}>
              <CopyIcon aria-hidden />
              <Trans>Duplicate</Trans>
            </DropdownMenuItem>
          ) : null}
          {canManage ? (
            <>
              {canCreate ? <DropdownMenuSeparator /> : null}
              <DropdownMenuItem variant="destructive" onClick={() => setOpenDialog("delete")}>
                <Trash2Icon aria-hidden />
                <Trans>Delete</Trans>
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      <CreateAgentDialog
        project={agent.project}
        isOpen={openDialog === "create"}
        onOpenChange={(isOpen) => {
          if (!isOpen) closeDialog()
        }}
      />
      {/* Mounted while it shows: it starts each time from the agent's name of the moment. */}
      {openDialog === "duplicate" ? (
        <DuplicateAgentDialog agent={agent} isOpen onClose={closeDialog} />
      ) : null}
      <ConfirmDialog
        isOpen={openDialog === "delete"}
        onOpenChange={(isOpen) => {
          if (!isOpen) closeDialog()
        }}
        title={<Trans>Delete Agent</Trans>}
        description={
          <Trans>Are you sure you want to delete "{name}"? This action is irreversible.</Trans>
        }
        confirmLabel={<Trans>Delete</Trans>}
        isDestructive
        isPending={remove.isPending}
        onConfirm={handleDelete}
      />
    </>
  )
}
