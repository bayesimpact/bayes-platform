/**
 * Starter suggestions: short texts the page that embeds the chat offers under the agent's
 * greeting, until the visitor writes. A click sends the text as the visitor's message.
 *
 * Set with the `suggestion` URL parameter of the chat page, repeated once per suggestion
 * (`data-suggestions` on the launcher, separated by "|").
 */
const URL_PARAM = "suggestion"
const ATTRIBUTE_SEPARATOR = "|"

export const MAX_SUGGESTIONS = 4
export const MAX_SUGGESTION_LENGTH = 80

/** The suggestions a chip can show: trimmed, cut to length, without empty ones or duplicates. */
function cleanSuggestions(suggestions: string[]): string[] {
  const shortened = suggestions
    // Array.from counts an emoji as one character, so the cut never splits it.
    .map((suggestion) =>
      Array.from(suggestion.trim()).slice(0, MAX_SUGGESTION_LENGTH).join("").trim(),
    )
    .filter((suggestion) => suggestion.length > 0)
  return [...new Set(shortened)].slice(0, MAX_SUGGESTIONS)
}

/** The suggestions of the chat page's URL (`location.search`). */
export function readSuggestions(search: string): string[] {
  return cleanSuggestions(new URLSearchParams(search).getAll(URL_PARAM))
}

/**
 * What the launcher adds to the query of the frame's URL for its `data-suggestions` attribute:
 * "" without suggestions. The query reaches the server, so a suggestion says nothing about who
 * the visitor is.
 */
export function suggestionsQuery(attribute: string | null | undefined): string {
  return cleanSuggestions((attribute ?? "").split(ATTRIBUTE_SEPARATOR))
    .map((suggestion) => `&${URL_PARAM}=${encodeURIComponent(suggestion)}`)
    .join("")
}
