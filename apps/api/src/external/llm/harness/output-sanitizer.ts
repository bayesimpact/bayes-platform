import {
  PSEUDO_TOOL_CALL_MAX_LEN,
  PSEUDO_TOOL_CALL_OPEN_RE,
  PSEUDO_TOOL_CALL_RE,
} from "./leaked-tool-call-detector"

// Channel-name keywords that Gemma 4 / GPT-OSS-style models emit as the name
// inside `<|channel>name<channel|>` openers. When such a name appears as a
// bare standalone line (between two marker pairs, after the opener has been
// stripped), we treat it as leaked-marker content and drop it too.
const CHANNEL_KEYWORDS = "thought|analysis|reasoning|finalize|commentary|final"

// Composite removals that need a full self-contained match. Safe to run on a
// partial streaming buffer because they only fire once both ends are present.
function stripPairedMarkers(text: string): string {
  return (
    text
      // Hallucinated tool-call tags verbalized into the text
      .replace(PSEUDO_TOOL_CALL_RE, "")
      // The wrapper a model puts around such a call (`<code>…</code>`, a
      // fenced block) is left empty by the removal above: drop it too.
      .replace(/<code>\s*<\/code>/gi, "")
      .replace(/```[a-z]*\s*```/gi, "")
      // <|channel>thought<channel|> ... <channel|> (eats nested openers too)
      .replace(new RegExp(`<\\|channel>(?:${CHANNEL_KEYWORDS})[\\s\\S]*?<channel\\|>`, "gi"), "")
      // Gemma 3 legacy: <unused N>thought ... <unused N>
      .replace(/<unused\d+>thought[\s\S]*?(?=<unused\d+>)/gi, "")
      // Bare keyword lines left behind between paired markers
      // (e.g. "thought\n" sitting between two stripped `<|channel>...<channel|>`).
      .replace(new RegExp(`^(?:${CHANNEL_KEYWORDS})\\s*\\n`, "gim"), "")
  )
}

// Single-token removals. DANGEROUS to run on a partial streaming buffer
// because they would consume one half of a marker that is still being
// streamed. Apply only to text we are committing to emit / at flush time.
function stripStrayTokens(text: string): string {
  return text
    .replace(/<\|"\|>/g, "")
    .replace(/<\|[a-z0-9_-]*>/gi, "")
    .replace(/<[a-z0-9_-]*\|>/gi, "")
    .replace(/<unused\d+>/g, "")
}

/**
 * Removes what a model leaks into its user-visible text that is not content:
 * thought tokens (`<|channel>...<channel|>`, `<unusedN>thought ...`, `<|...>`,
 * `<...|>`, `<unusedN>`) and tool calls verbalized in the text (see
 * {@link PSEUDO_TOOL_CALL_RE}).
 */
export class OutputSanitizer {
  /** Cleans a whole text. For a stream, see {@link stream}. */
  sanitize(text: string): string {
    return stripStrayTokens(stripPairedMarkers(text))
  }

  /** A sanitizer for one stream of text deltas. */
  stream(): StreamingOutputSanitizer {
    return new StreamingOutputSanitizer()
  }
}

// How many trailing characters to hold back from emission. Must be longer
// than the longest marker we might want to recognise once its closer
// arrives, so an in-progress marker is never split across two emits.
const HOLD_TAIL = 64
// Upper bound on the length of any single marker. When the planned cut
// point falls within this many characters of an earlier `<`, we MUST pull
// the cut back to that `<`: otherwise we would emit a partial marker.
const MAX_MARKER_LEN = 32

// A space ends a plain word. A bare tool name still needs to touch its
// opening brace. Leave the space in the buffer to preserve word boundaries.
// A channel name followed by blanks may still disappear on the next newline.
const LEADING_WORDS = /^(?:\p{L}+[ \t]+)*\p{L}+(?=[ \t])/u
const CHANNEL_NAME = new RegExp(`^(?:${CHANNEL_KEYWORDS})(?:[ \\t]|$)`, "i")

/**
 * Cleans a stream of text deltas. A marker such as
 * `<|channel>thought<channel|>` can be split across several deltas, so a delta
 * cannot be cleaned on its own. This holds back a small tail of the latest
 * text until no marker can still be mid-emission, then emits the cleaned
 * prefix. Call {@link flush} at the end of the stream.
 */
export class StreamingOutputSanitizer {
  private pending = ""
  private atStart = true

  /** Cleaned text that is safe to emit for this delta (empty while holding back). */
  feed(delta: string): string {
    // Strip any FULLY PAIRED markers from the buffer. Safe mid-stream:
    // paired regexes only fire once both ends are present.
    this.pending = stripPairedMarkers(this.pending + delta)

    let safeUntil = this.pending.length - HOLD_TAIL
    if (this.atStart && safeUntil <= 0) {
      const words = LEADING_WORDS.exec(this.pending)?.[0]
      if (!words || CHANNEL_NAME.test(words)) return ""
      this.atStart = false
      this.pending = this.pending.slice(words.length)
      return words
    }
    this.atStart = false
    if (safeUntil <= 0) return ""
    // A pseudo tool-call tag can be far longer than MAX_MARKER_LEN: if
    // one is still open in the buffer, hold everything back from its
    // `<` (bounded — a never-closing lookalike must not stall the stream).
    const pseudoOpen = this.pending.search(PSEUDO_TOOL_CALL_OPEN_RE)
    if (pseudoOpen !== -1 && this.pending.length - pseudoOpen < PSEUDO_TOOL_CALL_MAX_LEN) {
      safeUntil = Math.min(safeUntil, pseudoOpen)
    }
    const ltBeforeCut = Math.max(
      this.pending.lastIndexOf("<", safeUntil - 1),
      this.pending.lastIndexOf("[", safeUntil - 1),
    )
    if (ltBeforeCut !== -1 && safeUntil - ltBeforeCut < MAX_MARKER_LEN) {
      safeUntil = ltBeforeCut
    }
    if (safeUntil <= 0) return ""

    const emit = stripStrayTokens(this.pending.slice(0, safeUntil))
    this.pending = this.pending.slice(safeUntil)
    return emit
  }

  /** Cleaned text still held at the end of the stream. */
  flush(): string {
    const tail = stripStrayTokens(stripPairedMarkers(this.pending))
    this.pending = ""
    this.atStart = true
    return tail
  }
}
