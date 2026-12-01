import { Button } from "@bayes-platform/app-ui/components/button"
import type { AgentParamsDto } from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import { PlusCircleIcon } from "lucide-react"
import { useState } from "react"
import { InviteMembersDialog } from "./InviteMembersDialog"

export type InviteMembersButtonProps = {
  agent: AgentParamsDto
}

/** The button of the members' page that invites people to the agent, and its dialog. */
export function InviteMembersButton({ agent }: InviteMembersButtonProps) {
  const [isOpen, setIsOpen] = useState(false)
  return (
    <>
      <Button onClick={() => setIsOpen(true)}>
        <PlusCircleIcon aria-hidden />
        <Trans comment="Opens the dialog that invites people to an agent">Invite</Trans>
      </Button>
      {isOpen ? <InviteMembersDialog agent={agent} onClose={() => setIsOpen(false)} /> : null}
    </>
  )
}
