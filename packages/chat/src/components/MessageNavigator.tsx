import { InputGroupButton } from "@bayes-platform/app-ui/components/input-group"
import { useMessageScroller } from "@bayes-platform/app-ui/components/message-scroller"
import { Popover, PopoverContent, PopoverTrigger } from "@bayes-platform/app-ui/components/popover"
import { useLingui } from "@lingui/react/macro"
import { ListIcon } from "lucide-react"
import { useState } from "react"
import type { ChatMessage } from "../chat-messages"
import { NAVIGATOR_MIN_ENTRIES, navigatorEntriesOf } from "../message-navigator"
import { MessageNavigatorList } from "./MessageNavigatorList"

export type MessageNavigatorProps = {
  messages: ChatMessage[]
}

/**
 * The navigator of a conversation, in the bar of its message box: a button that lists the
 * person's messages, with a search, and scrolls the conversation to the one they pick. It shows
 * from the second message of the person on, and stands inside the conversation's scroller.
 */
export function MessageNavigator({ messages }: MessageNavigatorProps) {
  const { t } = useLingui()
  const { scrollToMessage } = useMessageScroller()
  const [isOpen, setIsOpen] = useState(false)
  const entries = navigatorEntriesOf(messages)
  if (entries.length < NAVIGATOR_MIN_ENTRIES) return null

  const handleJump = (messageId: string) => {
    scrollToMessage(messageId)
    setIsOpen(false)
  }

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger
        render={
          <InputGroupButton
            size="icon-sm"
            variant="ghost"
            className="rounded-full text-muted-foreground hover:text-foreground"
            aria-label={t`Jump to a message`}
          />
        }
      >
        <ListIcon aria-hidden />
      </PopoverTrigger>
      <PopoverContent side="top" align="start" className="w-72 p-0">
        <MessageNavigatorList entries={entries} onJump={handleJump} />
      </PopoverContent>
    </Popover>
  )
}
