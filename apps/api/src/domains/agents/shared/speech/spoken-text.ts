/** The longest text read aloud: what the speech servers take in one request. */
export const SPOKEN_TEXT_MAX_CHARS = 4000

/** The ISO 639-1 code of a BCP 47 tag, what the speech servers take: `fr-FR` gives `fr`. */
export function toLanguageCode(languageTag: string): string {
  return (languageTag.split(/[-_]/)[0] ?? languageTag).toLowerCase()
}

/**
 * The text of a reply as a voice reads it: Markdown without its marks, code blocks and tables
 * left out, a link read by its label. A text longer than `SPOKEN_TEXT_MAX_CHARS` stops at the
 * last sentence that fits.
 */
export function toSpokenText(markdown: string): string {
  const text = markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/^\s*\|.*\|\s*$/gm, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/^\s{0,3}>\s?/gm, "")
    .replace(/^\s*(?:[-*+]|\d+[.)])\s+/gm, "")
    .replace(/(\*\*|__|\*|_|~~)(\S(?:.*?\S)?)\1/g, "$2")
    .replace(/^\s*(?:-{3,}|\*{3,})\s*$/gm, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim()
  if (text.length <= SPOKEN_TEXT_MAX_CHARS) return text
  const head = text.slice(0, SPOKEN_TEXT_MAX_CHARS)
  const lastSentenceEnd = Math.max(head.lastIndexOf(". "), head.lastIndexOf(".\n"))
  return lastSentenceEnd > 0 ? head.slice(0, lastSentenceEnd + 1) : head
}
