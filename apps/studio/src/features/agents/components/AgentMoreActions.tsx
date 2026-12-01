import { Badge } from "@bayes-platform/app-ui/components/badge"
import { Button } from "@bayes-platform/app-ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@bayes-platform/app-ui/components/dropdown-menu"
import { ExternalLink } from "@bayes-platform/app-ui/compositions/ExternalLink"
import {
  AGENT_CREATE_PERMISSION,
  EVALUATION_UI_READ_PERMISSION,
} from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { useNavigate } from "@tanstack/react-router"
import {
  CircleCheckIcon,
  CopyIcon,
  EllipsisIcon,
  MessageSquareIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { ConfirmDialog } from "@/components/shared/ConfirmDialog"
import { VERSION_BADGE_CLASSES } from "@/lib/version-status"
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
  const { organizationId, projectId, agentId } = agentPathParams(agent)
  // The app lists no agent that only has a draft: its link shows once a version is in production.
  const productionRevision = agent.productionRevision
  const canOpenEvaluation = agent.project.permissions.includes(EVALUATION_UI_READ_PERMISSION)
  if (!canCreate && !canManage && productionRevision === null && !canOpenEvaluation) return null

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
        <DropdownMenuContent align="end" className="min-w-56">
          {/* The other apps open in a new tab, with a full page load: they are apps of their own. */}
          {productionRevision === null ? null : (
            <DropdownMenuItem
              render={
                <ExternalLink
                  href={`/app/o/${organizationId}/p/${projectId}/a/${agentId}`}
                  title={t`The agent as its users see it, in its published version.`}
                />
              }
            >
              <MessageSquareIcon aria-hidden />
              <Trans comment="The link to the app the users of an agent talk to it in">App</Trans>
              <Badge className={VERSION_BADGE_CLASSES.production}>
                <Trans comment="The version of an agent its users talk to">Production</Trans>
                <span className="font-bold">v{productionRevision}</span>
              </Badge>
            </DropdownMenuItem>
          )}
          {canOpenEvaluation ? (
            <DropdownMenuItem
              render={
                <ExternalLink
                  href={`/eval/o/${organizationId}/p/${projectId}/${agent.type}`}
                  title={t`Measure the agent's answers on a dataset.`}
                />
              }
            >
              <CircleCheckIcon aria-hidden />
              <Trans comment="The link to the app that evaluates an agent">Evaluation</Trans>
            </DropdownMenuItem>
          ) : null}
          {(productionRevision !== null || canOpenEvaluation) && (canCreate || canManage) ? (
            <DropdownMenuSeparator />
          ) : null}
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
