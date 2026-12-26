import { buttonVariants } from "@bayes-platform/app-ui/components/button"
import { ConversationView } from "@bayes-platform/chat"
import type { ConversationParamsDto } from "@bayes-platform/desk-contracts"
import { Trans } from "@lingui/react/macro"
import { Link } from "@tanstack/react-router"
import { cn } from "cn"
import { SquarePenIcon } from "lucide-react"
import {
  MemoryPanel,
  MemoryProposals,
  savedMemoryIdsOf,
  useMemoryOpener,
  useMemoryPanel,
} from "@/features/memory"
import { agentParamsOf } from "@/lib/agent-params"
import { useConversationForms } from "../hooks/use-conversation-forms"
import { ConversationMenu } from "./ConversationMenu"

export type ConversationPageProps = {
  conversation: ConversationParamsDto
  agentName: string
  /** Whether the project shows the sources of a reply (its `sources-tool` feature). */
  hasSourcesTool: boolean
}

/**
 * A conversation of the Desk: the chat, with what the Desk adds to it. The memory is a tab of the
 * side panel, beside the chat's own (the forms, the resources), which its menus open, and a reply
 * that saved a fact proposes it.
 */
export function ConversationPage({
  conversation,
  agentName,
  hasSourcesTool,
}: ConversationPageProps) {
  const forms = useConversationForms(conversation)
  const memory = useMemoryPanel(conversation)
  // The memory in the side panel's menus, which open its tab.
  useMemoryOpener(conversation, memory)

  return (
    <ConversationView
      conversation={conversation}
      agentName={agentName}
      forms={forms}
      headerEnd={<ConversationMenu conversation={conversation} />}
      sidePanel={
        memory.isOpen ? (
          <MemoryPanel
            id={memory.id}
            agent={conversation}
            takesFocus={memory.takesFocus}
            onClose={memory.close}
          />
        ) : null
      }
      renderReplyExtras={(message) => {
        const memoryIds = savedMemoryIdsOf(message.toolResults)
        return memoryIds.length > 0 ? (
          <MemoryProposals agent={conversation} memoryIds={memoryIds} />
        ) : null
      }}
      newConversationLink={
        <Link
          to="/o/$organizationId/p/$projectId/a/$agentId"
          params={agentParamsOf(conversation)}
          className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
        >
          <SquarePenIcon data-icon="inline-start" aria-hidden />
          <Trans>New conversation</Trans>
        </Link>
      }
      hasSourcesTool={hasSourcesTool}
    />
  )
}
