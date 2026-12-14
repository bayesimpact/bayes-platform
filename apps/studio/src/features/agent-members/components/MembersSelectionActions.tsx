import type {
  AgentMemberOutputDto,
  AgentParamsDto,
  MemberRoleOutputDto,
} from "@bayes-platform/studio-contracts"
import { plural } from "@lingui/core/macro"
import { Plural, Trans, useLingui } from "@lingui/react/macro"
import { useState } from "react"
import { toast } from "sonner"
import { ConfirmDialog } from "@/components/shared/ConfirmDialog"
import { isAgentOwner, memberNameOf } from "../agent-members"
import { useRemoveMembers } from "../api/mutations"
import { AddRolesDialog } from "./AddRolesDialog"
import { MembersBulkBar } from "./MembersBulkBar"

export type MembersSelectionActionsProps = {
  agent: AgentParamsDto
  /** The members picked in the table. */
  selectedMembers: AgentMemberOutputDto[]
  /** The roles a member can be given on the agent. */
  roles: MemberRoleOutputDto[]
  canUpdateRoles: boolean
  canRemoveMembers: boolean
  onClearSelection: () => void
}

/**
 * What the person does with the members picked in the table: add roles to them, or remove them
 * from the agent, each after a dialog. Nothing shows while no member is picked.
 */
export function MembersSelectionActions({
  agent,
  selectedMembers,
  roles,
  canUpdateRoles,
  canRemoveMembers,
  onClearSelection,
}: MembersSelectionActionsProps) {
  const { t } = useLingui()
  const removeMembers = useRemoveMembers(agent)
  const [pendingAction, setPendingAction] = useState<"addRoles" | "remove" | null>(null)
  const [firstMember] = selectedMembers
  if (!firstMember) return null
  const userIds = selectedMembers.map((member) => member.userId)
  const count = selectedMembers.length
  const name = memberNameOf(firstMember)

  const handleRemove = () =>
    removeMembers.mutate(
      { userIds },
      {
        onSuccess: () => {
          toast.success(
            t({ message: plural(count, { one: "# member removed", other: "# members removed" }) }),
          )
          setPendingAction(null)
          onClearSelection()
        },
        onError: () => toast.error(t`The members could not be removed. Try again.`),
      },
    )
  return (
    <>
      <MembersBulkBar
        selectedCount={count}
        onAddRoles={canUpdateRoles && roles.length > 0 ? () => setPendingAction("addRoles") : null}
        onRemove={canRemoveMembers ? () => setPendingAction("remove") : null}
        // An agent's owners are never removed from here.
        isRemoveBlocked={selectedMembers.some(isAgentOwner)}
        onClearSelection={onClearSelection}
      />
      {pendingAction === "addRoles" ? (
        <AddRolesDialog
          agent={agent}
          memberUserIds={userIds}
          roles={roles}
          onClose={() => setPendingAction(null)}
          onAdded={() => {
            setPendingAction(null)
            onClearSelection()
          }}
        />
      ) : null}
      <ConfirmDialog
        isOpen={pendingAction === "remove"}
        onOpenChange={(isOpen) => {
          if (!isOpen && !removeMembers.isPending) setPendingAction(null)
        }}
        title={<Plural value={count} one={`Remove ${name}?`} other="Remove # members?" />}
        description={
          <Trans>
            They lose their roles on this agent and stay members of the workspace. This cannot be
            undone.
          </Trans>
        }
        confirmLabel={<Trans comment="Removes the members picked from the agent">Remove</Trans>}
        isDestructive
        isPending={removeMembers.isPending}
        onConfirm={handleRemove}
      />
    </>
  )
}
