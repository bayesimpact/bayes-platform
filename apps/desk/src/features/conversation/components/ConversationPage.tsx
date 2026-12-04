import { ConversationView } from "@bayes-platform/chat"
import type { ConversationParamsDto } from "@bayes-platform/desk-contracts"
import {
  MemoryButton,
  MemoryPanel,
  MemoryProposals,
  savedMemoryIdsOf,
  useMemoryPanel,
} from "@/features/memory"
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
  const memoryPanel = useMemoryPanel(conversation)

  return (
    <ConversationView
      conversation={conversation}
      agentName={agentName}
      forms={forms}
      headerStart={
        <MemoryButton
          agent={conversation}
          isOpen={memoryPanel.isOpen}
          onToggle={memoryPanel.toggle}
        />
      }
      headerEnd={<ConversationMenu conversation={conversation} />}
      sidePanel={
        memoryPanel.isOpen ? (
          <MemoryPanel
            agent={conversation}
            takesFocus={memoryPanel.takesFocus}
            onClose={memoryPanel.close}
          />
        ) : null
      }
      onSidePanelDismiss={memoryPanel.close}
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
