/**
 * The values of the agent's {{variables}} a host page gives the widget: the launcher reads them from
 * its `data-variables` attribute, a JSON object of strings, and hands them to the chat frame in the
 * `variables` query parameter, base64url-encoded JSON. The frame sends them when it opens a session
 * (`CreatePublicSessionRequestDto.variables`). Anything that is not an object of strings is dropped,
 * so a typo on a partner page never blocks the chat.
 */
export type WidgetVariables = Record<string, string>

const MAX_VARIABLES = 20
const MAX_VALUE_LENGTH = 2000

export function parseVariables(json: string | null | undefined): WidgetVariables | undefined {
  if (!json) return undefined
  let value: unknown
  try {
    value = JSON.parse(json)
  } catch {
    return undefined
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined
  const entries = Object.entries(value)
    .filter(
      (entry): entry is [string, string] =>
        typeof entry[1] === "string" && entry[0].length > 0 && entry[1].length <= MAX_VALUE_LENGTH,
    )
    .slice(0, MAX_VARIABLES)
  return entries.length ? Object.fromEntries(entries) : undefined
}

export function encodeVariables(variables: WidgetVariables): string {
  const bytes = new TextEncoder().encode(JSON.stringify(variables))
  let binary = ""
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

export function decodeVariables(encoded: string | null | undefined): WidgetVariables | undefined {
  if (!encoded) return undefined
  try {
    const base64 = encoded.replace(/-/g, "+").replace(/_/g, "/")
    const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4))
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
    return parseVariables(new TextDecoder().decode(bytes))
  } catch {
    return undefined
  }
}
