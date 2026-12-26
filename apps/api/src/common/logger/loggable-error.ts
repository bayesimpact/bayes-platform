/** What decides if the text of a conversation may reach the logs. */
type LoggedConversation = { countersOnly?: boolean }

/**
 * The error as a log line shows it. For a conversation that keeps counters only, the kind of
 * the error alone: the message of a parsing or validation error quotes what the model wrote.
 */
export function loggableErrorMessage(
  error: unknown,
  { countersOnly }: LoggedConversation = {},
): string {
  if (countersOnly) return error instanceof Error ? error.name : "Error"
  return error instanceof Error ? error.message : String(error)
}

/** Same rule for a stack: the frames stay, the message at its head goes. */
export function loggableErrorStack(
  error: unknown,
  { countersOnly }: LoggedConversation = {},
): unknown {
  if (!(error instanceof Error)) return countersOnly ? "Error" : error
  if (!countersOnly) return error.stack
  const frames = (error.stack ?? "").split("\n").filter((line) => /^\s+at /.test(line))
  return [error.name, ...frames].join("\n")
}
