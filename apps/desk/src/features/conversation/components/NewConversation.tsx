import { Message, MessageContent } from "@bayes-platform/app-ui/components/message"
import { Composer, DocumentTagFilterPicker, Markdown } from "@bayes-platform/chat"
import type {
  AgentParamsDto,
  ConversationDocumentTagFilterDto,
} from "@bayes-platform/desk-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { useState } from "react"
import { toast } from "sonner"
import { useStartConversation } from "../api/mutations"

export type NewConversationProps = {
  agent: AgentParamsDto
  agentName: string
  /** The message the conversation opens with, when the agent has one. */
  greetingMessage: string | null
  /** The tags the conversation may narrow its search to, when the agent's settings allow it. */
  documentTagFilter: ConversationDocumentTagFilterDto | null
}

/**
 * A new conversation, before its first message, as in the Claude app: the agent's greeting, or a
 * question when it has none, and the message box. The first message creates the conversation and
 * opens it, where the greeting stays as the agent's first message.
 */
export function NewConversation({
  agent,
  agentName,
  greetingMessage,
  documentTagFilter,
}: NewConversationProps) {
  const { t } = useLingui()
  const startConversation = useStartConversation(agent)
  const [draft, setDraft] = useState("")
  const [scope, setScope] = useState("")
  const [hasTriedToSend, setHasTriedToSend] = useState(false)
  // The API refuses a conversation that picks no tag when the agent has no default.
  const isScopeMissing =
    documentTagFilter !== null && !scope && documentTagFilter.defaultValue === null
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 px-4 pb-16">
      {greetingMessage ? (
        <div className="w-full max-w-2xl">
          <h1 className="sr-only">
            <Trans>New conversation with {agentName}</Trans>
          </h1>
          <Message>
            <MessageContent className="text-base">
              <Markdown>{greetingMessage}</Markdown>
            </MessageContent>
          </Message>
        </div>
      ) : (
        <h1 className="text-center text-3xl font-semibold tracking-tight">
          <Trans>How can I help you today?</Trans>
        </h1>
      )}
      <div className="flex w-full max-w-2xl flex-col gap-4">
        {documentTagFilter ? (
          <DocumentTagFilterPicker
            options={documentTagFilter.options}
            value={scope}
            defaultValue={documentTagFilter.defaultValue}
            isMissing={hasTriedToSend && isScopeMissing}
            isDisabled={startConversation.isPending}
            onChange={setScope}
          />
        ) : null}
        <Composer
          agent={agent}
          agentName={agentName}
          content={draft}
          onContentChange={setDraft}
          isBusy={startConversation.isPending}
          onSend={(outgoing, restore) => {
            if (isScopeMissing) {
              setHasTriedToSend(true)
              // The box clears itself once this handler returns: its text goes back just after.
              queueMicrotask(restore)
              toast.error(t`Pick the part of the knowledge base this conversation searches.`)
              return
            }
            // Only the creation can fail here: a reply that fails shows in the conversation.
            startConversation.mutate(
              { outgoing, documentTagFilter: scope || undefined },
              {
                onError: () => {
                  restore()
                  toast.error(t`The conversation could not start. Try again.`)
                },
              },
            )
          }}
        />
      </div>
    </div>
  )
}
