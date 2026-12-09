import { Button } from "@bayes-platform/app-ui/components/button"
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@bayes-platform/app-ui/components/message-scroller"
import { HeaderActions } from "@bayes-platform/app-ui/compositions/HeaderActions"
import type {
  ConversationFormOutputDto,
  ConversationParamsDto,
} from "@bayes-platform/chat-contracts"
import { useNow } from "@bayes-platform/frontend-lib"
import { Trans } from "@lingui/react/macro"
import { useQuery, useSuspenseQuery } from "@tanstack/react-query"
import { ArrowDownIcon, RotateCcwIcon } from "lucide-react"
import { type ReactNode, useId, useState } from "react"
import { ANNOTATION_LAYER_ATTRIBUTE } from "../annotation"
import { useChat } from "../chat-context"
import {
  type ChatMessage,
  findRetryableMessage,
  isBeingWritten,
  lastReplyFollowUpQuestions,
} from "../chat-messages"
import { useCitedPassages } from "../hooks/use-cited-passages"
import { FORMS_TAB_ID, resourceTabId, useConversationPanel } from "../hooks/use-conversation-panel"
import { useConversationSend } from "../hooks/use-conversation-send"
import { useFormsOpener } from "../hooks/use-forms-opener"
import { withAppMessage } from "../mcp-apps"
import { ChatMessageView } from "./ChatMessageView"
import { CitedPassageBadges } from "./CitedPassageBadges"
import { Composer } from "./Composer"
import { FormsButton } from "./FormsButton"
import { FormsPanel } from "./FormsPanel"
import { MessageNavigator } from "./MessageNavigator"
import { QuoteReplyPopover } from "./QuoteReplyPopover"
import { ResourcePanel } from "./ResourcePanel"

/** The times of a conversation read in minutes: its clock moves once a minute. */
const CLOCK_INTERVAL_IN_MILLISECONDS = 60_000

export type ConversationViewProps = {
  conversation: ConversationParamsDto
  agentName: string
  /** The forms the agents filled in during the conversation, which its owner loads. */
  forms: ConversationFormOutputDto[]
  /** What the owner shows in the bar above the conversation, before the chat's own buttons. */
  headerStart?: ReactNode
  /** What the owner shows there after them. */
  headerEnd?: ReactNode
  /**
   * Places the chat's own button, the forms', among the owner's buttons that open the side
   * panel, between `headerStart` and `headerEnd`: it gets that button, `null` while the
   * conversation has no form. Without it, the button stands there alone.
   */
  renderPanelButtons?: (formsButton: ReactNode) => ReactNode
  /**
   * The owner's panel beside the conversation. A value React renders nothing for (`null`,
   * `undefined`, a boolean, an empty string) means it is closed.
   */
  sidePanel?: ReactNode
  /** Called when the chat opens one of its own panels: the owner then closes its own. */
  onSidePanelDismiss?: () => void
  /** What the owner adds to the bar of the message box, just before the button that sends. */
  composerToolbar?: ReactNode
  /** What the owner draws over the message box, such as an effect while a reply is on its way. */
  composerDecoration?: (state: { isBusy: boolean }) => ReactNode
  /** What the owner adds to a reply, between its resources and its sources. */
  renderReplyExtras?: (message: ChatMessage) => ReactNode
  /**
   * What the owner adds at the start of a reply's actions, before the copy button: `null` for
   * a reply it adds nothing to.
   */
  renderReplyActions?: (message: ChatMessage) => ReactNode
  /** Whether the project shows the sources of a reply (its `sources-tool` feature). */
  hasSourcesTool: boolean
}

/**
 * A conversation, as the shadcn Chat: the messages in a scroller that follows the reply while the
 * person stays at the end, and the message box under it.
 */
export function ConversationView({
  conversation,
  agentName,
  forms,
  headerStart,
  headerEnd,
  renderPanelButtons,
  sidePanel = null,
  onSidePanelDismiss,
  composerToolbar,
  composerDecoration,
  renderReplyExtras,
  renderReplyActions,
  hasSourcesTool,
}: ConversationViewProps) {
  const chat = useChat()
  const { data: messages } = useSuspenseQuery(chat.messagesQueryOptions(conversation))
  const sending = useConversationSend(conversation, messages)
  const now = useNow(CLOCK_INTERVAL_IN_MILLISECONDS, true)
  const isBusy = sending.isSending || messages.some((message) => isBeingWritten(message, now))
  const retryableMessage = isBusy ? null : findRetryableMessage(messages, now)
  const followUpQuestions = lastReplyFollowUpQuestions(messages, isBusy)
  const lastPosition = messages.length - 1
  const [draft, setDraft] = useState("")
  const composerId = useId()
  const panel = useConversationPanel(
    sidePanel != null && typeof sidePanel !== "boolean" && sidePanel !== "",
  )
  // The forms in the side panel's « + » menu, which takes their button's place while it shows.
  useFormsOpener(forms, panel.openForms)
  // The element the messages render in, where the passages they quote are found.
  const [messageLayer, setMessageLayer] = useState<HTMLElement | null>(null)
  const citedPassages = useCitedPassages(messages, messageLayer)
  const hasSettledApps = messages.some(
    (message) => message.mcpApps.length > 0 && message.status !== "streaming",
  )
  // useQuery: optional data, read once a reply shows an MCP App, which must not hold it back.
  const mcpAppsHtml = useQuery({
    ...chat.mcpAppsHtmlQueryOptions(conversation),
    enabled: hasSettledApps,
  })
  const appsHtml = { htmls: mcpAppsHtml.data ?? [], isPending: mcpAppsHtml.isPending }
  // The buttons of the questions go away once one is sent: the focus moves to the message box,
  // so a keyboard user does not start again from the top of the page.
  const handleFollowUpQuestion = (question: string) => {
    sending.send({ content: question, attachment: null })
    document.getElementById(composerId)?.focus()
  }
  // An app's message joins what the person wrote, and the focus goes to the box to send it.
  const handleAppMessage = (text: string) => {
    setDraft((current) => withAppMessage(current, text))
    document.getElementById(composerId)?.focus()
  }
  const formsButton =
    forms.length > 0 ? (
      <FormsButton
        forms={forms}
        isOpen={panel.isFormsOpen}
        onToggle={() => {
          if (!panel.isFormsOpen && !panel.hasHost) onSidePanelDismiss?.()
          panel.toggleForms()
        }}
      />
    ) : null

  return (
    <MessageScrollerProvider autoScroll>
      <HeaderActions>
        {headerStart}
        {renderPanelButtons ? renderPanelButtons(formsButton) : formsButton}
        {headerEnd}
      </HeaderActions>
      <div className="flex min-h-0 min-w-0 flex-1">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="min-h-0 flex-1">
            {messages.length === 0 ? (
              <h1 className="mt-24 text-center text-3xl font-semibold tracking-tight">
                <Trans>How can I help you today?</Trans>
              </h1>
            ) : (
              <QuoteReplyPopover
                annotations={sending.annotations}
                onSave={sending.saveAnnotation}
                messageBoxId={composerId}
                firstNumber={citedPassages.nextNumber}
                onReplyClick={citedPassages.showChipAt}
              >
                {messageLayer ? (
                  <CitedPassageBadges citedPassages={citedPassages} layer={messageLayer} />
                ) : null}
                <MessageScroller>
                  <MessageScrollerViewport>
                    {/*
                      The numbers of annotations are drawn around the list, which counts its
                      children to scroll to a new message, and fills the height in its place.
                    */}
                    <div
                      ref={setMessageLayer}
                      className="relative flex h-max min-h-full flex-col"
                      {...{ [ANNOTATION_LAYER_ATTRIBUTE]: "" }}
                    >
                      {/* The first line stands clear of the bar's fade, with the number of an
                          annotation raised above it. */}
                      <MessageScrollerContent
                        aria-busy={isBusy}
                        className="mx-auto w-full max-w-3xl flex-1 gap-0 px-4 pt-10 pb-6"
                      >
                        {messages.map((message, position) => (
                          <MessageScrollerItem
                            // A message keeps its element when its id changes: the reply takes
                            // the server's id at its start, and the saved messages replace the
                            // local ones once it ends. A new element would read, to the scroller,
                            // as a new message to scroll to. A conversation only grows at its end.
                            // biome-ignore lint/suspicious/noArrayIndexKey: see above.
                            key={position}
                            messageId={message.id}
                            scrollAnchor={message.role === "user"}
                          >
                            <ChatMessageView
                              conversation={conversation}
                              message={message}
                              now={now}
                              hasSourcesTool={hasSourcesTool}
                              appsHtml={appsHtml}
                              onAppMessage={handleAppMessage}
                              onOpenResource={(resource) => {
                                panel.openResource(resource)
                                if (!panel.hasHost) onSidePanelDismiss?.()
                              }}
                              renderReplyExtras={renderReplyExtras}
                              renderReplyActions={renderReplyActions}
                              citedPassages={citedPassages}
                              taskChecks={sending.taskChecks}
                              followUpQuestions={position === lastPosition ? followUpQuestions : []}
                              onFollowUpQuestion={handleFollowUpQuestion}
                            />
                          </MessageScrollerItem>
                        ))}
                        {retryableMessage !== null ? (
                          <div className="mt-3">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => sending.retry(retryableMessage)}
                            >
                              <RotateCcwIcon data-icon="inline-start" aria-hidden />
                              <Trans>Retry</Trans>
                            </Button>
                          </div>
                        ) : null}
                      </MessageScrollerContent>
                    </div>
                  </MessageScrollerViewport>
                  <MessageScrollerButton>
                    <ArrowDownIcon aria-hidden />
                    <span className="sr-only">
                      <Trans>Scroll to the latest message</Trans>
                    </span>
                  </MessageScrollerButton>
                </MessageScroller>
              </QuoteReplyPopover>
            )}
          </div>
          <div className="mx-auto w-full max-w-3xl px-4 pb-4">
            <Composer
              agentName={agentName}
              inputId={composerId}
              content={draft}
              onContentChange={setDraft}
              isBusy={isBusy}
              annotationCount={sending.annotations.length}
              taskCount={sending.taskChecks.pending.length}
              navigation={<MessageNavigator messages={messages} />}
              toolbar={composerToolbar}
              decoration={composerDecoration}
              onSend={sending.send}
            />
          </div>
        </div>
        {sidePanel}
        {panel.isFormsOpen && forms.length > 0 ? (
          <FormsPanel id={FORMS_TAB_ID} forms={forms} onClose={panel.closeForms} />
        ) : null}
        {panel.openedResources.map((resource) => (
          <ResourcePanel
            key={resource.url}
            id={resourceTabId(resource.url)}
            resource={resource}
            onClose={() => panel.closeResource(resource.url)}
          />
        ))}
      </div>
    </MessageScrollerProvider>
  )
}
