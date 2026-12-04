import {
  MessageScroller,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@bayes-platform/app-ui/components/message-scroller"
import { cn } from "cn"
import type { ReactNode } from "react"
import type { ChatMessage } from "../chat-messages"

export type NavigatorStageProps = {
  /** The messages the scroller shows, which the navigator jumps to. */
  messages: ChatMessage[]
  /** What stands in the bar under the scroller, as the navigator does in the message box. */
  children: ReactNode
}

/**
 * A conversation's scroller, as `ConversationView` lays it out, with its messages as plain text
 * and a bar under it: the navigator and its list read what the scroller shows, and scroll it.
 */
export function NavigatorStage({ messages, children }: NavigatorStageProps) {
  return (
    <MessageScrollerProvider>
      <div className="flex h-[32rem] w-full max-w-2xl flex-col gap-3">
        <div className="min-h-0 flex-1 rounded-xl border">
          <MessageScroller>
            <MessageScrollerViewport>
              <MessageScrollerContent className="gap-4 p-4">
                {messages.map((message) => (
                  <MessageScrollerItem
                    key={message.id}
                    messageId={message.id}
                    scrollAnchor={message.role === "user"}
                  >
                    <p
                      className={cn(
                        "text-sm whitespace-pre-wrap",
                        message.role === "user"
                          ? "ml-auto max-w-[80%] rounded-2xl bg-muted px-3 py-2"
                          : "min-h-40 text-muted-foreground",
                      )}
                    >
                      {message.content === "" && message.attachment?.fileName
                        ? `📎 ${message.attachment.fileName}`
                        : message.content}
                    </p>
                  </MessageScrollerItem>
                ))}
              </MessageScrollerContent>
            </MessageScrollerViewport>
          </MessageScroller>
        </div>
        <div className="flex items-center gap-2 rounded-full border px-3 py-1">{children}</div>
      </div>
    </MessageScrollerProvider>
  )
}
