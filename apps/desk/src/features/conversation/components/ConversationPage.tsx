import { ConversationView } from "@caseai-connect/chat"
import type { ConversationParamsDto } from "@caseai-connect/desk-contracts"
import { useState } from "react"
import { MemoryButton, MemoryPanel, MemoryProposals, savedMemoryIdsOf } from "@/features/memory"
import { useConversationForms } from "../hooks/use-conversation-forms"
import { ConversationMenu } from "./ConversationMenu"

export type ConversationPageProps = {
  conversation: ConversationParamsDto
  agentName: string
  /** Whether the project shows the sources of a reply (its `sources-tool` feature). */
  hasSourcesTool: boolean
}

/**
 * A conversation of the Desk: the chat, with what the Desk adds to it. The memory has its button
 * and its panel beside the conversation, and a reply that saved a fact proposes it.
 */
export function ConversationPage({
  conversation,
  agentName,
  hasSourcesTool,
}: ConversationPageProps) {
  const forms = useConversationForms(conversation)
  const [isMemoryOpen, setIsMemoryOpen] = useState(false)

  return (
    <ConversationView
      conversation={conversation}
      agentName={agentName}
      forms={forms}
      headerStart={
        <MemoryButton
          agent={conversation}
          isOpen={isMemoryOpen}
          onToggle={() => setIsMemoryOpen((current) => !current)}
        />
      }
      headerEnd={<ConversationMenu conversation={conversation} />}
      sidePanel={
        isMemoryOpen ? (
          <MemoryPanel agent={conversation} onClose={() => setIsMemoryOpen(false)} />
        ) : null
      }
      onSidePanelDismiss={() => setIsMemoryOpen(false)}
      renderReplyExtras={(message) => {
        const memoryIds = savedMemoryIdsOf(message.toolResults)
        return memoryIds.length > 0 ? (
          <MemoryProposals agent={conversation} memoryIds={memoryIds} />
        ) : null
      }}
      hasSourcesTool={hasSourcesTool}
    />
  )
}
