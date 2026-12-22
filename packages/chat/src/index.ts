// The chat the apps share: the chat object (`createChat`, which holds the calls to the API and
// the stream of a reply) and its provider, the logic and hooks around it, and the components that
// show a conversation: the view of a conversation, the message box and the view of one reply.
// Only what the apps import is exported here, by name, so an export they stop using shows as
// unused.
export { composeMessage } from "./annotation"
export { createChat } from "./api/create-chat"
export { ChatProvider } from "./ChatProvider"
export { useChat } from "./chat-context"
export { type ChatToolResult, type OutgoingMessage, toChatMessages } from "./chat-messages"
export { ChatMessageView } from "./components/ChatMessageView"
export { Composer } from "./components/Composer"
export { ConversationSkeleton } from "./components/ConversationSkeleton"
export { ConversationView } from "./components/ConversationView"
export { DocumentTagFilterPicker } from "./components/DocumentTagFilterPicker"
export { HighlightedCodeBlock } from "./components/HighlightedCodeBlock"
export { Markdown } from "./components/Markdown"
export { fieldLabelOf, fieldTextOf } from "./field-text"
export { isFormTool } from "./form-tools"
export { useCitedPassages } from "./hooks/use-cited-passages"
export { useTaskChecks } from "./hooks/use-task-checks"
export type { AppsHtml } from "./mcp-apps"
export { taskCheckLine } from "./task-checks"
