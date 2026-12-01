import type { EmbedIntegrationMode } from "@bayes-platform/api-contracts"

export function isEmbedIntegrationMode(value: unknown): value is EmbedIntegrationMode {
  return value === "widget" || value === "api"
}

export type ParsedAllowedOrigins =
  | { ok: true; origins: string[] }
  | { ok: false; invalid: string[] }

/**
 * Checks the allowed origins of an embed configuration and gives them in the form a browser
 * writes them in an `Origin` header: `scheme://host[:port]`, lowercase, no trailing slash, the
 * default port left out. The list is compared with that header and, for the widget, becomes the
 * sources of a `frame-ancestors` directive: an entry with a path, a wildcard or a space would
 * never match the first and would break or widen the second, so it is refused here.
 */
export function parseAllowedOrigins(entries: unknown): ParsedAllowedOrigins {
  if (!Array.isArray(entries)) return { ok: false, invalid: [String(entries)] }
  const origins: string[] = []
  const invalid: string[] = []
  for (const entry of entries) {
    const origin = typeof entry === "string" ? toOrigin(entry) : null
    if (origin === null) invalid.push(String(entry))
    else if (!origins.includes(origin)) origins.push(origin)
  }
  return invalid.length > 0 ? { ok: false, invalid } : { ok: true, origins }
}

/** Only what a host name or an IP literal holds, so nothing else reaches a header. */
const ORIGIN_PATTERN = /^https?:\/\/[a-z0-9.[\]:-]+$/

function toOrigin(entry: string): string | null {
  const trimmed = entry.trim()
  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    return null
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null
  if (url.username || url.password || url.search || url.hash) return null
  // A lone trailing slash is how people copy an address: taken as the origin. A real path is not.
  if (url.pathname !== "/" || /[?#]$/.test(trimmed)) return null
  return ORIGIN_PATTERN.test(url.origin) ? url.origin : null
}
