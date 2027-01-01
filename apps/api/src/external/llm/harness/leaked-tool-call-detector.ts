// Hallucinated tool-call syntax that Gemini models (lite especially) leak
// into the TEXT stream instead of emitting a real functionCall, e.g.
// `<call:default_api:some_tool xmlns:default_api=... />` or
// `<function:default_api:some_tool{args}` (brace-terminated, no `>` at all),
// or even `Lie:default_api:some_tool{args}` (no `<` at all: the namespace is
// glued to a garbled word, and only the argument braces delimit the call).
// `default_api` is an internal Gemini tool namespace; none of these tags can
// ever be legitimate user-facing content. A tag is complete either at its
// closing `>` or, for the brace variant, at the `}` that closes its (flat)
// argument object — with an optional `/>` glued right after.
//
// Newest variant (Gemma, production): the bare tool name glued to its
// argument object, `mandatory_tool{categoryNames:[...],suggestedTitle:...}`.
// No `<`, no `call:`, no `default_api:` — the only shape left is
// `identifier{key:value,...}`. The match is tool-name agnostic on purpose:
// the model can hallucinate the name too, and a leaked call to an unknown
// tool must still be hidden (recovery then reports it as undeclared). The
// argument object must start with a `key:` so prose such as
// `function foo() {}` or `{a, b}` never matches; the identifier must not be
// glued to a preceding word char, `:` or `.` (a `default_api:` prefix stays
// with the family above, which also removes the prefix).
const BARE_CALL = String.raw`(?<![\w:.])[a-zA-Z_][a-zA-Z0-9_]*\{\s*(?:[a-zA-Z_][a-zA-Z0-9_]*\s*:[^{}]*)?\}\/?>?`
// Gemma variant: the bare tool name in square brackets, `[concludeHandoff]`,
// written as a marker at the end of the message instead of calling the tool.
// A camelCase identifier (one inner capital at least) keeps citations `[1]`
// and plain words out; a following `(` or `[` is a markdown link, kept.
const BRACKET_CALL = String.raw`\[([a-z][a-z0-9]*[A-Z][a-zA-Z0-9_]*)\](?![(\[])`
// These patterns run on whole replies, on the thread that serves every request, so their time must
// grow in line with the text. No part of the text may be scanned again from every position before
// it: a prefix starts only where a run of its characters starts, and a call holds at most 4
// openers (`<call:<default_api:tool{...}`), or a long series of openers that never close would be
// read again from each of them.
const TAG_OPENER = String.raw`<\/?(?:call|function|default_api)[:\s]`
/** A tag from its opener up to one of the `closers`. */
const tagUntil = (closers: string) =>
  `(?:${TAG_OPENER}[^<${closers}]*(?:<(?!${TAG_OPENER.slice(1)})[^<${closers}]*)*){1,4}`
const TAG_CALL = String.raw`${tagUntil(">{")}\{[^{}]*\}\/?>?|${tagUntil(">")}>`
// The slash is the one a call may end with: `tool{...}/Lie:default_api:tool{...}`.
const GLUED_PREFIX = String.raw`(?<=^|[\s<>{}]\/?)[^\s<>{}]*:`
const NAMESPACED_CALL = String.raw`(?:${GLUED_PREFIX})?(?:default_api:(?:(?!default_api:)[^\s<>{}])*){1,4}\{[^{}]*\}\/?>?`
export const PSEUDO_TOOL_CALL_RE = new RegExp(
  `${TAG_CALL}|${NAMESPACED_CALL}|${BARE_CALL}|${BRACKET_CALL}`,
  "g",
)

const OPEN_TAG_RE = new RegExp(TAG_OPENER, "i")
const OPEN_BRACES_RE = new RegExp(
  String.raw`(?:${GLUED_PREFIX})?default_api:|(?<![\w:.])[a-zA-Z_][a-zA-Z0-9_]*\{\s*(?:$|[a-zA-Z_][a-zA-Z0-9_]*\s*:)`,
  "i",
)

/**
 * Where the first call of that family that has no closer yet (still streaming) starts, or -1: no
 * `>` after it for the tag variants, no `}` for the brace variants. So each variant is searched
 * only after the last closer of its kind.
 */
export function findOpenPseudoToolCall(text: string): number {
  const openIndexes = [
    { openRe: OPEN_TAG_RE, from: text.lastIndexOf(">") + 1 },
    { openRe: OPEN_BRACES_RE, from: text.lastIndexOf("}") + 1 },
  ].flatMap(({ openRe, from }) => {
    const index = text.slice(from).search(openRe)
    return index === -1 ? [] : [from + index]
  })
  return openIndexes.length === 0 ? -1 : Math.min(...openIndexes)
}

// The name follows the last namespace of its run.
const CALL_NAME_RE = new RegExp(
  String.raw`(?:<\/?(?:call|function)[:\s]|(?:${GLUED_PREFIX})?default_api[:\s])([^>{(\s]+)`,
  "i",
)

// Give up holding the stream back after this many buffered characters: a
// legitimate `<call:`-looking text (vanishingly unlikely) must not stall the
// stream forever.
export const PSEUDO_TOOL_CALL_MAX_LEN = 600

/**
 * A tool call the model VERBALIZED in the text channel instead of emitting
 * it (documented Gemini failure family): the call never reached the tool
 * channel, so the platform did NOT execute it. `raw` keeps the whole leaked
 * tag — it already carries the arguments the model intended, in a malformed
 * form, which is what makes recovery possible.
 */
export type LeakedToolCall = {
  name: string
  raw: string
}

/** Finds the tool calls a model wrote in its text instead of calling them. */
export class LeakedToolCallDetector {
  /** The tool calls verbalized in `text`, one per tool name. */
  find(text: string): LeakedToolCall[] {
    const byName = new Map<string, LeakedToolCall>()
    // The leaked tag is malformed and comes in variants; the tool name is the
    // last `:`-separated segment of the tag opener, before its arguments
    // (`{...}`, ` attr=...`, or the closing `>`).
    for (const match of text.matchAll(PSEUDO_TOOL_CALL_RE)) {
      const raw = match[0]
      const opener = CALL_NAME_RE.exec(raw)
      // Bare `identifier{...}` variant: the identifier is the tool name.
      const bareName = opener === null ? /^[a-zA-Z_][a-zA-Z0-9_]*(?=\{)/.exec(raw)?.[0] : undefined
      // Bracketed `[identifier]` variant.
      const bracketName =
        opener === null ? /^\[([a-zA-Z_][a-zA-Z0-9_]*)\]$/.exec(raw)?.[1] : undefined
      const segments = (opener?.[1] ?? bareName ?? bracketName ?? "").split(":").filter(Boolean)
      const name = segments.at(-1)
      if (name && name !== "default_api" && /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name)) {
        if (!byName.has(name)) byName.set(name, { name, raw })
      }
    }
    return [...byName.values()]
  }
}
