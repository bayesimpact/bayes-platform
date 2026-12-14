import { messageSegmentsOf } from "./annotation"
import type { ChatMessage } from "./chat-messages"
import { taskChecksOf } from "./task-checks"

/** A message of the person the navigator lists: its id, and the line that names it. */
export type NavigatorEntry = { id: string; label: string }

/** A text on one line, as a row of a list shows it. */
function onOneLine(text: string): string {
  return text.replace(/\s+/g, " ").trim()
}

/**
 * The line that names a person's message: its text, with the passages it quotes and its code as
 * plain text, else the name of the file it attached, else the tasks it ticked.
 */
function labelOf(message: ChatMessage): string {
  const text = onOneLine(
    messageSegmentsOf(message.content)
      .map((segment) => segment.text)
      .join(""),
  )
  if (text !== "") return text
  const fileName = onOneLine(message.attachment?.fileName ?? "")
  if (fileName !== "") return fileName
  return onOneLine(
    taskChecksOf(message.content)
      .map((check) => check.text)
      .join(", "),
  )
}

/**
 * The messages of the person a conversation can jump to, in their order. A message with nothing
 * to name it is left out.
 */
export function navigatorEntriesOf(messages: ChatMessage[]): NavigatorEntry[] {
  return messages.flatMap((message): NavigatorEntry[] => {
    if (message.role !== "user") return []
    const label = labelOf(message)
    return label === "" ? [] : [{ id: message.id, label }]
  })
}

/** The entries whose line holds the search, whatever its case. All of them for a blank search. */
export function searchNavigatorEntries(
  entries: NavigatorEntry[],
  search: string,
): NavigatorEntry[] {
  const searched = onOneLine(search).toLowerCase()
  if (searched === "") return entries
  return entries.filter((entry) => entry.label.toLowerCase().includes(searched))
}

/** A conversation gets its navigator from its second message of the person on. */
export const NAVIGATOR_MIN_ENTRIES = 2
