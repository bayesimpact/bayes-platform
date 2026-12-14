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
import { EVALUATION_UI_READ_PERMISSION } from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { useNavigate } from "@tanstack/react-router"
import {
  CircleCheckIcon,
  CopyIcon,
  EllipsisIcon,
  LayoutGridIcon,
  MessageSquareIcon,
  Trash2Icon,
} from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { ConfirmDialog } from "@/components/shared/ConfirmDialog"
import { VERSION_BADGE_CLASSES } from "@/lib/version-status"
import { useDeleteAgent, useForgetAgentQueries } from "../api/mutations"
import { agentPathParams } from "../find-agent"
import { forgetAgent } from "../recent-agents"
import { canUpdateAgent, type StudioAgent } from "../studio-agents"
import { canCreateAgent } from "../studio-projects"
import { DuplicateAgentDialog } from "./DuplicateAgentDialog"

export type AgentMoreActionsProps = {
  agent: StudioAgent
}

/**
 * The "More" menu of an agent's pages: the actions used less often, as the Studio of apps/web
 * keeps them out of the page's first row: the links to the agent's workspace in the Studio of
 * apps/web, which everyone here may open, to the app and to Evaluation; the agent's managers
 * duplicate it, when they may also create agents, and delete it. A new agent starts from the
 * command center, at the end of its workspace's agents.
 */
export function AgentMoreActions({ agent }: AgentMoreActionsProps) {
  const { t } = useLingui()
  const navigate = useNavigate()
  const remove = useDeleteAgent(agentPathParams(agent))
  const forgetAgentQueries = useForgetAgentQueries(agentPathParams(agent))
  const [openDialog, setOpenDialog] = useState<"duplicate" | "delete" | null>(null)
  const closeDialog = () => setOpenDialog(null)
  const canCreate = canCreateAgent(agent.project)
  const canManage = canUpdateAgent(agent)
  const name = agent.name
  const { organizationId, projectId, agentId } = agentPathParams(agent)
  // The app lists no agent that only has a draft: its link shows once a version is in production.
  const productionRevision = agent.productionRevision
  // Only the evaluator role of the workspace grants it: its owners and admins see no Evaluation.
  const canOpenEvaluation = agent.project.permissions.includes(EVALUATION_UI_READ_PERMISSION)

  const handleDelete = () =>
    remove.mutate(undefined, {
      onSuccess: () => {
        toast.success(t`Agent deleted successfully`)
        closeDialog()
        forgetAgent(agent.id)
        // The home opens another agent of the person, or says that none is left.
        void navigate({ to: "/", replace: true }).then(forgetAgentQueries)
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
          {/* The other apps load whole, as apps of their own: the Studio, where the playground
              comes from, in the same tab, the app and Evaluation in a new one. */}
          <DropdownMenuItem
            render={
              // biome-ignore lint/a11y/useAnchorContent: Base UI renders the item's icon and text inside the link.
              <a
                href={`/studio/o/${organizationId}/p/${projectId}`}
                title={t`The agent's workspace in the Studio.`}
              />
            }
          >
            <LayoutGridIcon aria-hidden />
            <Trans comment="The link to the Studio of the platform, where the playground comes from">
              Studio
            </Trans>
          </DropdownMenuItem>
          {productionRevision === null ? null : (
            <DropdownMenuItem
              render={
                <ExternalLink
                  href={`/app/o/${organizationId}/p/${projectId}/a/${agentId}`}
                  title={t`The agent as its users see it, in its version in production.`}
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
          {canManage ? <DropdownMenuSeparator /> : null}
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
