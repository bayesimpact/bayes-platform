/** The text parts of a generated answer, joined. */
export function extractTextFromContent(content: unknown): string {
  if (!Array.isArray(content)) return ""
  return content
    .filter(
      (part): part is { type: "text"; text: string } =>
        typeof part === "object" &&
        part !== null &&
        (part as { type?: unknown }).type === "text" &&
        typeof (part as { text?: unknown }).text === "string",
    )
    .map((part) => part.text)
    .join("")
}

/** The text deltas of a stream, joined. */
export function extractTextFromStreamChunks(chunks: readonly unknown[]): string {
  let text = ""
  for (const chunk of chunks) {
    if (
      typeof chunk === "object" &&
      chunk !== null &&
      (chunk as { type?: unknown }).type === "text-delta" &&
      typeof (chunk as { delta?: unknown }).delta === "string"
    ) {
      text += (chunk as { delta: string }).delta
    }
  }
  return text
}

/**
 * The raw stream chunks of a call, with each run of text, tool-input and
 * reasoning deltas collapsed into one chunk, so the raw response recorded on
 * the trace reads as a few blocks instead of hundreds of deltas.
 */
export function groupStreamChunksForReadability(chunks: readonly unknown[]): unknown[] {
  const grouped: unknown[] = []
  type DeltaKind = "text" | "tool-input" | "reasoning"
  type Buffer = {
    kind: DeltaKind
    id?: string
    text: string
    // biome-ignore lint/suspicious/noExplicitAny: passthrough metadata varies
    extra?: Record<string, any>
  }
  let buffer: Buffer | null = null

  const startedField: Record<DeltaKind, string> = {
    text: "text",
    "tool-input": "input",
    reasoning: "text",
  }

  const flushBuffer = () => {
    if (buffer !== null) {
      grouped.push({
        type: `${buffer.kind}-stream-collapsed`,
        ...(buffer.id !== undefined ? { id: buffer.id } : {}),
        ...buffer.extra,
        [startedField[buffer.kind]]: buffer.text,
      })
      buffer = null
    }
  }

  const startBuffer = (kind: DeltaKind, c: Record<string, unknown>) => {
    flushBuffer()
    const { type: _ignored, id, delta: _ignored2, ...extra } = c
    buffer = { kind, id: typeof id === "string" ? id : undefined, text: "", extra }
  }

  const appendDelta = (kind: DeltaKind, c: Record<string, unknown>) => {
    if (buffer === null || buffer.kind !== kind) {
      startBuffer(kind, c)
    }
    if (buffer !== null && typeof c.delta === "string") {
      buffer.text += c.delta
    }
  }

  for (const chunk of chunks) {
    // biome-ignore lint/suspicious/noExplicitAny: stream chunk shape varies by provider
    const c = chunk as any
    switch (c?.type) {
      case "text-start":
        startBuffer("text", c)
        break
      case "text-delta":
        appendDelta("text", c)
        break
      case "text-end":
        flushBuffer()
        break
      case "tool-input-start":
        startBuffer("tool-input", c)
        break
      case "tool-input-delta":
        appendDelta("tool-input", c)
        break
      case "tool-input-end":
        flushBuffer()
        break
      case "reasoning-start":
        startBuffer("reasoning", c)
        break
      case "reasoning-delta":
        appendDelta("reasoning", c)
        break
      case "reasoning-end":
        flushBuffer()
        break
      default:
        flushBuffer()
        grouped.push(chunk)
    }
  }
  flushBuffer()
  return grouped
}
