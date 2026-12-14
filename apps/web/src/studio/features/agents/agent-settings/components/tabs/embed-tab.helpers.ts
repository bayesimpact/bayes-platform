import { toUiLocale } from "@/common/utils/get-locale"

/**
 * Origin of the public API, from the base URL of the private API. The API serves its
 * private routes under `/api` and the public chat routes under `/public`, on one origin.
 */
export function toPublicApiOrigin(privateApiUrl: string): string {
  return privateApiUrl.replace(/\/+$/, "").replace(/\/api$/, "")
}

/**
 * Reads the allowed sites an admin typed, one per line (commas work too), as the origins the API
 * stores: `scheme://host[:port]`. `invalid` lists the entries that are not a site address, as
 * typed. The API applies the same rule (`allowed-origins.ts`) and refuses what this lets through.
 */
export function parseAllowedOriginsText(text: string): { origins: string[]; invalid: string[] } {
  const origins: string[] = []
  const invalid: string[] = []
  for (const entry of text.split(/[\n,]/).map((part) => part.trim())) {
    if (!entry) continue
    const origin = toOrigin(entry)
    if (origin === null) invalid.push(entry)
    else if (!origins.includes(origin)) origins.push(origin)
  }
  return { origins, invalid }
}

function toOrigin(entry: string): string | null {
  if (!URL.canParse(entry)) return null
  const url = new URL(entry)
  if (url.protocol !== "http:" && url.protocol !== "https:") return null
  if (url.username || url.password || url.search || url.hash) return null
  if (url.pathname !== "/" || /[?#]$/.test(entry)) return null
  return /^https?:\/\/[a-z0-9.[\]:-]+$/.test(url.origin) ? url.origin : null
}

/** Page of the help center in the language of the app, or null when no help center is set. */
export function toHelpPageUrl(
  helpCenterUrl: string | undefined,
  language: string | undefined,
  slug: string,
): string | null {
  if (!helpCenterUrl) return null
  return `${helpCenterUrl.replace(/\/+$/, "")}/${toUiLocale(language)}/${slug}`
}
