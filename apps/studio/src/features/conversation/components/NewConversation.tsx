import { Message, MessageContent } from "@bayes-platform/app-ui/components/message"
import { Composer, DocumentTagFilterPicker, Markdown } from "@bayes-platform/chat"
import type { AgentParamsDto } from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { useState } from "react"
import { toast } from "sonner"
import { useStartConversation } from "../api/mutations"
import { useDocumentTagFilter } from "../hooks/use-document-tag-filter"
import { usePlaygroundVersion } from "../hooks/use-playground-version"
import { usePromptVariables } from "../hooks/use-prompt-variables"
import { ComposerGlow } from "./ComposerGlow"
import { PlaygroundTag } from "./PlaygroundTag"
import { PlaygroundVersionSelect } from "./PlaygroundVersionSelect"
import { PromptVariablesFields } from "./PromptVariablesFields"

export type NewConversationProps = {
  agent: AgentParamsDto
  agentName: string
  /** The message the conversation opens with, when the agent has one, until its versions load. */
  greetingMessage: string | null
  /** Whether the project's playground asks the values of the agent's `{{variables}}`. */
  hasPromptVariables: boolean
  /** Shows the history of the agent's versions. */
  onShowVersions?: () => void
}

/**
 * A new playground conversation, before its first message, as in the Desk: the agent's greeting,
 * or a line that names the playground when it has none, the variables its
 * instructions declare, and the message box, whose bar holds the version of the settings to run. The first message creates the
 * conversation and opens it, where the greeting stays as the agent's first message.
 */
export function NewConversation({
  agent,
  agentName,
  greetingMessage,
  hasPromptVariables,
  onShowVersions,
}: NewConversationProps) {
  const { t } = useLingui()
  const startConversation = useStartConversation(agent)
  const { version } = usePlaygroundVersion(agent)
  const variables = usePromptVariables(version, hasPromptVariables)
  const documentTagFilter = useDocumentTagFilter(agent, version)
  const [draft, setDraft] = useState("")
  // The greeting of the version the playground runs, once its versions are known: it follows
  // the person's choice and what they change in the agent's settings.
  const greeting = version ? version.greetingMessage?.trim() || null : greetingMessage
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 px-4 pb-16">
      {greeting ? (
        <div className="w-full max-w-2xl">
          <h1 className="sr-only">
            <Trans>New conversation with {agentName}</Trans>
          </h1>
          <Message>
            <MessageContent className="text-base">
              <Markdown>{greeting}</Markdown>
            </MessageContent>
          </Message>
        </div>
      ) : (
        <h1 className="text-center text-3xl font-semibold tracking-tight">
          <Trans>Try {agentName} in the playground</Trans>
        </h1>
      )}
      <div className="flex w-full max-w-2xl flex-col gap-8">
        {documentTagFilter.scope || variables.fields.length > 0 ? (
          // The playground's tag rises above the box: the gap keeps it off the fields' last line.
          <div className="flex flex-col gap-4">
            {documentTagFilter.scope ? (
              <DocumentTagFilterPicker
                options={documentTagFilter.options}
                value={documentTagFilter.picked}
                defaultValue={documentTagFilter.defaultValue}
                isMissing={documentTagFilter.isMissing}
                isDisabled={startConversation.isPending}
                onChange={documentTagFilter.setPicked}
              />
            ) : null}
            {variables.fields.length > 0 ? (
              <PromptVariablesFields fields={variables.fields} onChange={variables.setValue} />
            ) : null}
          </div>
        ) : null}
        <Composer
          agent={agent}
          agentName={agentName}
          content={draft}
          onContentChange={setDraft}
          isBusy={startConversation.isPending}
          toolbar={<PlaygroundVersionSelect agent={agent} onShowHistory={onShowVersions} />}
          decoration={({ isBusy }) => (
            <>
              <PlaygroundTag placement="box" />
              <ComposerGlow isBusy={isBusy} />
            </>
          )}
          onSend={(outgoing, restore) => {
            // The API refuses a conversation whose variable has neither a value nor a default.
            if (documentTagFilter.hasMissingValue) {
              documentTagFilter.markTriedToSend()
              // The box clears itself once this handler returns: its text goes back just after.
              queueMicrotask(restore)
              toast.error(t`Pick the part of the knowledge base this conversation searches.`)
              return
            }
            if (variables.hasMissingValue) {
              variables.markTriedToSend()
              queueMicrotask(restore)
              toast.error(t`Give a value to each variable that has no default.`)
              return
            }
            const sentVariables = { ...variables.values, ...documentTagFilter.variables }
            // Only the creation can fail here: a reply that fails shows in the conversation.
            startConversation.mutate(
              {
                outgoing,
                agentSettingsRevision: version?.revision,
                variables: Object.keys(sentVariables).length > 0 ? sentVariables : undefined,
              },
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
