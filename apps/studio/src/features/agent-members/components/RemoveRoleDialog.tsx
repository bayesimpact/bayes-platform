import type {
  AgentMemberOutputDto,
  AgentParamsDto,
  MemberRoleOutputDto,
} from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { toast } from "sonner"
import { ConfirmDialog } from "@/components/shared/ConfirmDialog"
import { memberNameOf, roleLabelOf } from "../agent-members"
import { useRemoveMemberRole } from "../api/mutations"

export type RemoveRoleDialogProps = {
  agent: AgentParamsDto
  agentName: string
  /** The member who loses the role. */
  member: AgentMemberOutputDto
  /** The role taken from them, which they hold on the agent. */
  role: MemberRoleOutputDto
  /** Closes the dialog: with nothing changed, or once the role is removed. */
  onClose: () => void
}

/**
 * Asks before one role is taken from a member of the agent, in the words of the page of a member
 * in the Studio of apps/web, then removes it. The table has many rows where that page had one
 * member, so the dialog names the member too. Their last role goes the same way: they then
 * leave the list, and stay members of the workspace. Mounted only while open.
 */
export function RemoveRoleDialog({
  agent,
  agentName,
  member,
  role: heldRole,
  onClose,
}: RemoveRoleDialogProps) {
  const { t, i18n } = useLingui()
  const removeRole = useRemoveMemberRole(agent)
  const role = roleLabelOf(heldRole, (descriptor) => i18n._(descriptor))
  const resource = agentName

  const handleConfirm = () =>
    removeRole.mutate(
      { userId: member.userId, roleKey: heldRole.key },
      {
        onSuccess: () => {
          toast.success(t`Role removed`)
          onClose()
        },
        onError: () => toast.error(t`The role could not be removed. Try again.`),
      },
    )
  return (
    <ConfirmDialog
      isOpen
      // While the role is removed, the dialog stays: a second call could start otherwise.
      onOpenChange={(isOpen) => {
        if (!isOpen && !removeRole.isPending) onClose()
      }}
      title={
        <Trans>
          Remove {role} on {resource}?
        </Trans>
      }
      description={
        <>
          <span className="block font-medium text-foreground">{memberNameOf(member)}</span>
          <Trans>Their permissions on this agent change right away.</Trans>
        </>
      }
      confirmLabel={<Trans comment="Takes a role from a member of the agent">Remove</Trans>}
      isDestructive
      isPending={removeRole.isPending}
      onConfirm={handleConfirm}
    />
  )
}
