import { buttonVariants } from "@bayes-platform/app-ui/components/button"
import { ExternalLink } from "@bayes-platform/app-ui/compositions/ExternalLink"
import { SidePanel } from "@bayes-platform/app-ui/compositions/SidePanel"
import { Trans } from "@lingui/react/macro"
import { ExternalLinkIcon } from "lucide-react"
import { type OpenedResource, youtubeEmbedUrlOf } from "../resource-media"

export type ResourcePanelProps = {
  /** The id of its tab, under a side panel host. */
  id?: string
  resource: OpenedResource
  onClose: () => void
}

/**
 * A resource a reply points to, open beside the conversation, as an artifact opens in the Claude
 * app: a video plays, an image shows, a page or a file shows in a frame. Many sites refuse a
 * frame, which the page cannot tell: the panel says so, and opens the resource in a new tab too.
 */
export function ResourcePanel({ id, resource, onClose }: ResourcePanelProps) {
  const title = resource.title
  return (
    <SidePanel
      id={id}
      title={title}
      onClose={onClose}
      footer={
        <ExternalLink
          href={resource.url}
          hasIcon={false}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <ExternalLinkIcon data-icon="inline-start" aria-hidden />
          {resource.kind === "video" ? (
            <Trans>Open on YouTube</Trans>
          ) : (
            <Trans>Open in a new tab</Trans>
          )}
        </ExternalLink>
      }
    >
      <div className="flex h-full flex-col gap-3">
        {resource.kind === "video" ? (
          <div className="aspect-video w-full overflow-hidden rounded-lg bg-muted">
            <iframe
              src={youtubeEmbedUrlOf(resource.videoId)}
              title={title}
              className="size-full"
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          </div>
        ) : null}
        {resource.kind === "image" ? (
          <img
            src={resource.url}
            alt={title}
            className="w-full rounded-lg bg-muted object-contain"
          />
        ) : null}
        {resource.kind === "page" ? (
          <>
            <iframe
              src={resource.url}
              title={title}
              className="min-h-96 w-full flex-1 rounded-lg border bg-background"
              // The page runs as on its own site, apart from the app, and opens no window.
              sandbox="allow-scripts allow-same-origin allow-forms"
              referrerPolicy="no-referrer"
            />
            <p className="text-xs text-muted-foreground">
              <Trans>
                If the page stays blank, its site does not allow being shown here: open it in a new
                tab.
              </Trans>
            </p>
          </>
        ) : null}
        {resource.description && resource.kind !== "page" ? (
          <p className="whitespace-pre-line text-muted-foreground">{resource.description}</p>
        ) : null}
      </div>
    </SidePanel>
  )
}
