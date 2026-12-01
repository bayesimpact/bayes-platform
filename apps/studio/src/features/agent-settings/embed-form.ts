import type {
  EmbedConfigOutputDto,
  EmbedIntegrationModeDto,
  UpdateEmbedConfigInputDto,
} from "@bayes-platform/studio-contracts"

/** How an agent is embedded, as the fields of its tab hold it: "" where the API takes `null`. */
export type EmbedFormValues = {
  isEnabled: boolean
  integrationMode: EmbedIntegrationModeDto
  /** The sites allowed to use the agent, one per line, as the person types them. */
  allowedOrigins: string
  isPublicPageEnabled: boolean
  title: string
  logoUrl: string
  primaryColor: string
  bannerText: string
}

export function embedFormValuesOf(config: EmbedConfigOutputDto): EmbedFormValues {
  return {
    isEnabled: config.isEnabled,
    integrationMode: config.integrationMode,
    allowedOrigins: config.allowedOrigins.join("\n"),
    isPublicPageEnabled: config.isPublicPageEnabled,
    title: config.title ?? "",
    logoUrl: config.logoUrl ?? "",
    primaryColor: config.primaryColor ?? "",
    bannerText: config.bannerText ?? "",
  }
}

/** Only what a host name or an IP literal holds, as the API checks it. */
const ORIGIN_PATTERN = /^https?:\/\/[a-z0-9.[\]:-]+$/

/**
 * The origin of a site address, `scheme://host[:port]`, or `null` for anything else: another
 * scheme, a path, a query, credentials. A lone slash at the end is how people copy an address,
 * and is taken as the origin.
 */
function siteOriginOf(entry: string): string | null {
  if (!URL.canParse(entry)) return null
  const url = new URL(entry)
  const isWebAddress = url.protocol === "http:" || url.protocol === "https:"
  const hasMoreThanAnOrigin =
    url.username !== "" ||
    url.password !== "" ||
    url.search !== "" ||
    url.hash !== "" ||
    url.pathname !== "/" ||
    /[?#]$/.test(entry)
  if (!isWebAddress || hasMoreThanAnOrigin) return null
  return ORIGIN_PATTERN.test(url.origin) ? url.origin : null
}

/**
 * Reads the allowed sites a person typed, one per line (commas work too), as the origins the API
 * stores, each once. `invalid` lists the entries that are not a site address, as typed. The API
 * applies the same rule, and refuses what this would let through.
 */
export function parseAllowedSites(text: string): { origins: string[]; invalid: string[] } {
  const origins: string[] = []
  const invalid: string[] = []
  for (const entry of text.split(/[\n,]/).map((part) => part.trim())) {
    if (!entry) continue
    const origin = siteOriginOf(entry)
    if (origin === null) invalid.push(entry)
    else if (!origins.includes(origin)) origins.push(origin)
  }
  return { origins, invalid }
}

/** What a save sends, or the entries that keep it from being sent. */
export type EmbedSave =
  | { isValid: true; changes: UpdateEmbedConfigInputDto }
  | { isValid: false; invalidSites: string[] }

/**
 * What a save sends: every field of the tab, a blank one as `null`. Off, the tab shows none of
 * its settings: a save only turns the integration off, and the API keeps the rest as saved.
 */
export function embedSaveOf(values: EmbedFormValues): EmbedSave {
  if (!values.isEnabled) return { isValid: true, changes: { isEnabled: false } }
  const { origins, invalid } = parseAllowedSites(values.allowedOrigins)
  if (invalid.length > 0) return { isValid: false, invalidSites: invalid }
  return {
    isValid: true,
    changes: {
      isEnabled: true,
      integrationMode: values.integrationMode,
      allowedOrigins: origins,
      isPublicPageEnabled: values.isPublicPageEnabled,
      title: values.title.trim() || null,
      logoUrl: values.logoUrl.trim() || null,
      primaryColor: values.primaryColor.trim() || null,
      bannerText: values.bannerText.trim() || null,
    },
  }
}

/** What to copy to embed an agent, each built on the base URL of the embed bundle. */
export function embedLinksOf(embedToken: string, embedBaseUrl: string, apiOrigin: string) {
  const base = embedBaseUrl.replace(/\/+$/, "")
  return {
    /** The script tag that shows the agent's widget on a page. */
    snippet: `<script src="${base}/launcher.js" data-token="${embedToken}"></script>`,
    /** The agent's own page, full screen, to share as a link. */
    publicPage: `${base}/index.html?embedToken=${embedToken}&displayMode=drawer`,
    /** The base URL of the public chat API of the agent. */
    apiBaseUrl: `${apiOrigin.replace(/\/+$/, "")}/public/v1/agents/${embedToken}`,
  }
}

/**
 * A page of the help center in the person's language, or `null` when the install has no help
 * center. The help center is written in French and in English: any other language reads English.
 */
export function helpPageUrlOf(
  helpCenterUrl: string | undefined,
  locale: string,
  slug: string,
): string | null {
  if (!helpCenterUrl) return null
  const language = locale.toLowerCase().startsWith("fr") ? "fr" : "en"
  return `${helpCenterUrl.replace(/\/+$/, "")}/${language}/${slug}`
}
