import { Button } from "@bayes-platform/app-ui/components/button"
import { Checkbox } from "@bayes-platform/app-ui/components/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@bayes-platform/app-ui/components/dialog"
import { Label } from "@bayes-platform/app-ui/components/label"
import type { AgentParamsDto, MemberRoleOutputDto } from "@bayes-platform/studio-contracts"
import { plural } from "@lingui/core/macro"
import { Plural, Trans, useLingui } from "@lingui/react/macro"
import { useId, useState } from "react"
import { toast } from "sonner"
import { roleLabelOf } from "../agent-members"
import { useAddMemberRoles } from "../api/mutations"

export type AddRolesDialogProps = {
  agent: AgentParamsDto
  /** The members picked, who get the roles. */
  memberUserIds: string[]
  /** The roles a member can be given on the agent. */
  roles: MemberRoleOutputDto[]
  /** Closes the dialog, with nothing changed. */
  onClose: () => void
  /** Called once the roles were added. */
  onAdded: () => void
}

/**
 * Picks the roles to add to the members picked, and adds them. Mounted only while open, so each
 * opening starts with no role picked.
 */
export function AddRolesDialog({
  agent,
  memberUserIds,
  roles,
  onClose,
  onAdded,
}: AddRolesDialogProps) {
  const { t, i18n } = useLingui()
  const id = useId()
  const addRoles = useAddMemberRoles(agent)
  const [roleKeys, setRoleKeys] = useState<string[]>([])
  const [isMissingChoice, setIsMissingChoice] = useState(false)
  const memberCount = memberUserIds.length

  const toggleRole = (roleKey: string, isChecked: boolean) => {
    setIsMissingChoice(false)
    setRoleKeys((current) =>
      isChecked ? [...current, roleKey] : current.filter((key) => key !== roleKey),
    )
  }
  const handleConfirm = () => {
    if (roleKeys.length === 0) {
      setIsMissingChoice(true)
      return
    }
    addRoles.mutate(
      { userIds: memberUserIds, roleKeys },
      {
        onSuccess: () => {
          toast.success(
            t({
              message: plural(memberCount, {
                one: "Roles added to # member",
                other: "Roles added to # members",
              }),
            }),
          )
          onAdded()
        },
      },
    )
  }
  return (
    <Dialog
      open
      // While the roles are added, the dialog stays: a second call could start otherwise.
      onOpenChange={(isNowOpen) => {
        if (!isNowOpen && !addRoles.isPending) onClose()
      }}
    >
      <DialogContent showCloseButton={!addRoles.isPending}>
        <DialogHeader>
          <DialogTitle>
            <Plural
              value={memberCount}
              one="Add roles to # member"
              other="Add roles to # members"
            />
          </DialogTitle>
          <DialogDescription>
            <Trans>
              The roles add to the ones they already hold. Their permissions on this agent change
              right away.
            </Trans>
          </DialogDescription>
        </DialogHeader>
        <fieldset className="flex flex-col gap-3" disabled={addRoles.isPending}>
          <legend className="sr-only">{t`Roles`}</legend>
          {roles.map((role) => (
            <div key={role.key} className="flex items-center gap-2">
              <Checkbox
                id={`${id}-${role.key}`}
                checked={roleKeys.includes(role.key)}
                onCheckedChange={(isChecked) => toggleRole(role.key, isChecked)}
              />
              <Label htmlFor={`${id}-${role.key}`}>
                {roleLabelOf(role, (descriptor) => i18n._(descriptor))}
              </Label>
            </div>
          ))}
        </fieldset>
        {isMissingChoice ? (
          <p role="alert" className="text-sm text-destructive">
            <Trans>Pick at least one role.</Trans>
          </p>
        ) : null}
        {addRoles.isError ? (
          <p role="alert" className="text-sm text-destructive">
            <Trans>The roles could not be added. Try again.</Trans>
          </p>
        ) : null}
        <DialogFooter>
          <Button variant="outline" disabled={addRoles.isPending} onClick={onClose}>
            <Trans>Cancel</Trans>
          </Button>
          <Button disabled={addRoles.isPending} onClick={handleConfirm}>
            <Trans>Add roles</Trans>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
