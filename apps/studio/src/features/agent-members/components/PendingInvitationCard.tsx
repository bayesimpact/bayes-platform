import { Button } from "@bayes-platform/app-ui/components/button"
import { CopyButton } from "@bayes-platform/app-ui/compositions/CopyButton"
import { relativeTimeOf } from "@bayes-platform/frontend-lib"
import type { AgentInvitationOutputDto, AgentParamsDto } from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { Trash2Icon } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { ConfirmDialog } from "@/components/shared/ConfirmDialog"
import { invitationLinkOf, invitationRoleLabelOf } from "../agent-members"
import { useRevokeInvitation } from "../api/mutations"

export type PendingInvitationCardProps = {
  agent: AgentParamsDto
  agentName: string
  invitation: AgentInvitationOutputDto
  /** The moment the invitation's date is told from, as "5 minutes ago". */
  now: number
}

/**
 * One pending invitation that gives the agent: who was invited, when, and what the invitation
 * gives. Its link is copied to send it to the person, and the invitation can be deleted. An
 * invitation to the project loses only this agent.
 */
export function PendingInvitationCard({
  agent,
  agentName,
  invitation,
  now,
}: PendingInvitationCardProps) {
  const { t, i18n } = useLingui()
  const revoke = useRevokeInvitation(agent)
  const [isConfirming, setIsConfirming] = useState(false)
  const email = invitation.invitedEmail
  const isProjectInvitation = invitation.targetType === "project"
  const invitedAt =
    relativeTimeOf(invitation.invitedAt, now, i18n.locale) ??
    t({ message: "just now", comment: "Something that happened less than a minute ago" })
  const revokeLabel = isProjectInvitation
    ? t`Remove this agent from the invitation`
    : t`Delete invitation`
  // An admin of the project is admin of every agent: the invitation lists none.
  const agents = !isProjectInvitation
    ? ""
    : invitation.role === "admin"
      ? t`Every agent`
      : invitation.agents.map((invited) => invited.name).join(", ")
  return (
    <li className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium break-all">{email}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            <Trans>Invited {invitedAt}</Trans>
          </p>
        </div>
        <CopyButton
          text={invitationLinkOf(email, window.location.origin)}
          label={t`Copy invitation link`}
        />
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={revokeLabel}
          title={revokeLabel}
          className="text-muted-foreground hover:text-destructive"
          onClick={() => setIsConfirming(true)}
        >
          <Trash2Icon aria-hidden />
        </Button>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-md bg-muted/50 px-3 py-2 text-sm">
        <dt className="text-muted-foreground">
          {isProjectInvitation ? (
            <Trans>Workspace role</Trans>
          ) : (
            <Trans comment="What an invitation gives: the role on the agent">Role</Trans>
          )}
        </dt>
        <dd className="font-medium">
          {invitationRoleLabelOf(invitation, (descriptor) => i18n._(descriptor))}
        </dd>
        {agents ? (
          <>
            <dt className="text-muted-foreground">
              <Trans>Agent access</Trans>
            </dt>
            <dd>{agents}</dd>
          </>
        ) : null}
      </dl>
      <ConfirmDialog
        isOpen={isConfirming}
        onOpenChange={(isOpen) => {
          if (!isOpen && !revoke.isPending) setIsConfirming(false)
        }}
        title={
          isProjectInvitation ? (
            <Trans>Remove this agent from the invitation?</Trans>
          ) : (
            <Trans>Delete invitation?</Trans>
          )
        }
        description={
          isProjectInvitation ? (
            <Trans>
              {email} will no longer get {agentName}. The rest of the invitation stays.
            </Trans>
          ) : (
            <Trans>{email} will no longer be able to accept this invitation.</Trans>
          )
        }
        confirmLabel={<Trans>Confirm</Trans>}
        isDestructive
        isPending={revoke.isPending}
        onConfirm={() =>
          revoke.mutate(invitation.id, {
            onSuccess: () => setIsConfirming(false),
            onError: () => toast.error(t`The invitation could not be deleted. Try again.`),
          })
        }
      />
    </li>
  )
}
