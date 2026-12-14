/**
 * The addresses of the chat widget, as the API's environment gives them.
 *
 * WEB_AGENT_WIDGET_URL is the widget's address: the one the Studio writes in the snippet of a
 * partner's page. WEB_AGENT_WIDGET_EXTRA_URLS lists, separated by commas, other addresses that
 * show the same widget, such as a former address that pages still load while the widget moves
 * to a new one. Without WEB_AGENT_WIDGET_URL there is no widget, and the extra addresses are
 * left out.
 *
 * WEB_AGENT_EMBED_URL and WEB_AGENT_EMBED_EXTRA_URLS, the former names of the two variables,
 * are still read when the new ones are not set.
 */
export function getAgentWidgetAppUrls(env: NodeJS.ProcessEnv = process.env): URL[] {
  const mainUrl = toUrl(env.WEB_AGENT_WIDGET_URL) ?? toUrl(env.WEB_AGENT_EMBED_URL)
  if (!mainUrl) return []
  const extraUrls = (env.WEB_AGENT_WIDGET_EXTRA_URLS ?? env.WEB_AGENT_EMBED_EXTRA_URLS ?? "")
    .split(",")
    .flatMap((entry) => toUrl(entry) ?? [])
  const urls: URL[] = []
  for (const url of [mainUrl, ...extraUrls]) {
    if (!urls.some((known) => known.origin === url.origin)) urls.push(url)
  }
  return urls
}

function toUrl(value: string | undefined): URL | null {
  const trimmed = value?.trim()
  if (!trimmed) return null
  const withScheme = /^https?:\/\//.test(trimmed) ? trimmed : `https://${trimmed}`
  return URL.canParse(withScheme) ? new URL(withScheme) : null
}
