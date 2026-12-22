/** The name of a session variable, as a `{{variable}}` of the instructions is named. */
const VARIABLE_NAME = /^[A-Za-z0-9_-]{1,64}$/

/**
 * The session variables an embedding page gives the widget, in its `data-variables` attribute: a
 * JSON object of texts, such as `{"region":"Europe"}`. They open each new session, as the public
 * API's `variables` do, and `document_tag_filter` holds the id of the tag an agent with a document
 * tag filter searches. Names that are no variable's and values that are no text are left out. `undefined` when none is left, or when
 * the text is no JSON object.
 */
export function parseEmbedVariables(
  raw: string | null | undefined,
): Record<string, string> | undefined {
  if (!raw?.trim()) return undefined
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return undefined
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return undefined
  const entries = Object.entries(parsed).flatMap(([name, value]) =>
    VARIABLE_NAME.test(name) && typeof value === "string" && value.trim()
      ? [[name, value.trim()] as const]
      : [],
  )
  return entries.length > 0 ? Object.fromEntries(entries) : undefined
}

/** The name the variables travel under, in the fragment of the frame's URL. */
const FRAGMENT_PARAM = "variables"

/**
 * The fragment the launcher ends the frame's URL with, to hand the variables to the widget's page:
 * "" without variables. A fragment stays in the browser, where a query string would reach the
 * server that serves the page, its logs and the `Referer` of what the page loads. A variable may
 * say who the visitor is.
 */
export function embedVariablesFragment(variables: Record<string, string> | undefined): string {
  if (!variables) return ""
  return `#${new URLSearchParams({ [FRAGMENT_PARAM]: JSON.stringify(variables) })}`
}

/** The variables of the frame's URL, as the launcher wrote them in its fragment (`location.hash`). */
export function readEmbedVariablesFragment(hash: string): string | undefined {
  return new URLSearchParams(hash.replace(/^#/, "")).get(FRAGMENT_PARAM) ?? undefined
}

/**
 * The variables as one stable text, their names sorted: a stored session opened with other
 * variables is not taken up again.
 */
export function embedVariablesKey(variables: Record<string, string> | undefined): string {
  if (!variables) return ""
  return JSON.stringify(
    Object.keys(variables)
      .sort()
      .map((name) => [name, variables[name]]),
  )
}
