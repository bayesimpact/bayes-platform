import type {
  EmbedConfigOutputDto,
  UpdateEmbedConfigInputDto,
} from "@bayes-platform/studio-contracts"

/** How an agent is embedded, as the fields of its tab hold it: "" where the API takes `null`. */
export type EmbedFormValues = {
  isEnabled: boolean
  /** The origins allowed to embed the agent, separated by commas. */
  allowedOrigins: string
  title: string
  logoUrl: string
  primaryColor: string
  bannerText: string
}

export function embedFormValuesOf(config: EmbedConfigOutputDto): EmbedFormValues {
  return {
    isEnabled: config.isEnabled,
    allowedOrigins: config.allowedOrigins.join(", "),
    title: config.title ?? "",
    logoUrl: config.logoUrl ?? "",
    primaryColor: config.primaryColor ?? "",
    bannerText: config.bannerText ?? "",
  }
}

/** What a save sends: every field of the tab, a blank one as `null`. */
export function embedConfigOf(values: EmbedFormValues): UpdateEmbedConfigInputDto {
  return {
    isEnabled: values.isEnabled,
    allowedOrigins: values.allowedOrigins
      .split(/[\n,]/)
      .map((origin) => origin.trim())
      .filter(Boolean),
    title: values.title.trim() || null,
    logoUrl: values.logoUrl.trim() || null,
    primaryColor: values.primaryColor.trim() || null,
    bannerText: values.bannerText.trim() || null,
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
