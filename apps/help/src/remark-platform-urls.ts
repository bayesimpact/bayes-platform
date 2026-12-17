/**
 * Remark plugin: on the pages listed in `pages`, replaces `$API_BASE` and `$APP_URL` in
 * code (blocks and inline) with the URLs of this install, so the examples can be copied
 * and run as they are. A URL the build does not know keeps its `$NAME` form.
 *
 * In the container image the build sees placeholders, replaced when the container starts
 * (docker/40-runtime-config.sh), so one image still serves every install.
 */
interface MarkdownNode {
  type: string
  value?: string
  children?: MarkdownNode[]
}

interface MarkdownFile {
  path?: string
  history?: string[]
}

interface PlatformUrlsOptions {
  pages: string[]
  apiBaseUrl?: string
  appUrl?: string
}

function stripTrailingSlash(url: string | undefined): string | undefined {
  return url ? url.replace(/\/+$/, "") : undefined
}

export function remarkPlatformUrls({ pages, apiBaseUrl, appUrl }: PlatformUrlsOptions) {
  const replacements = [
    { marker: "$API_BASE", url: stripTrailingSlash(apiBaseUrl) },
    { marker: "$APP_URL", url: stripTrailingSlash(appUrl) },
  ]

  function replaceIn(node: MarkdownNode): void {
    if ((node.type === "code" || node.type === "inlineCode") && node.value) {
      for (const { marker, url } of replacements) {
        if (url) node.value = node.value.split(marker).join(url)
      }
    }
    for (const child of node.children ?? []) replaceIn(child)
  }

  return () => (tree: MarkdownNode, file: MarkdownFile) => {
    const filePath = file.path ?? file.history?.[0] ?? ""
    const isListed = pages.some((page) => filePath.endsWith(`/${page}.mdx`))
    if (isListed) replaceIn(tree)
  }
}
