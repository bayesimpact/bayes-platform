/** The message the launcher sends when the host page calls window.__agentStudioAsk(text). */
export const ASK_MESSAGE = "agent-studio:ask"

/** The longest question the host page may send, in characters. */
export const ASK_MAX_LENGTH = 2000

/**
 * The question of an `agent-studio:ask` message, trimmed and cut to ASK_MAX_LENGTH, or null when
 * the message is of another type or carries no text.
 */
export function parseAskMessage(data: unknown): string | null {
  if (typeof data !== "object" || data === null) return null
  const { type, text } = data as { type?: unknown; text?: unknown }
  if (type !== ASK_MESSAGE || typeof text !== "string") return null
  const question = text.trim().slice(0, ASK_MAX_LENGTH)
  return question || null
}
