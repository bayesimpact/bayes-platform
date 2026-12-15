import { cn } from "@bayes-platform/ui/utils"
import { FileTextIcon, Link2Icon, PlayIcon } from "lucide-react"
import { useState } from "react"
import { resolveLink } from "./ResourceCard"
import { getYouTubeId, hasImageExtension, youTubeThumbnailUrl } from "./resource-media"

export type ResourceThumbnailData = {
  /** A typed URL, or the link of an uploaded file. Empty while a file is not saved yet. */
  link: string
  /** The type of an uploaded file. Leave out for a typed URL. */
  fileMimeType?: string
}

type Media =
  | { kind: "video"; src: string }
  | { kind: "image"; src: string }
  | { kind: "file" }
  | { kind: "link" }

function mediaOf({ link, fileMimeType }: ResourceThumbnailData): Media {
  if (fileMimeType !== undefined) {
    // An uploaded file: its type says whether there is a picture to show, so nothing is
    // requested for a PDF or a spreadsheet.
    if (fileMimeType.startsWith("image/") && link) return { kind: "image", src: resolveLink(link) }
    return { kind: "file" }
  }
  const youTubeId = getYouTubeId(link)
  if (youTubeId) return { kind: "video", src: youTubeThumbnailUrl(youTubeId, "mq") }
  if (hasImageExtension(link)) return { kind: "image", src: link }
  return { kind: "link" }
}

const sizes = {
  sm: { frame: "w-10", icon: "size-4", play: "size-5", playIcon: "size-2.5" },
  md: { frame: "w-16", icon: "size-5", play: "size-7", playIcon: "size-3.5" },
}

/**
 * A small square picture of a resource for lists: the preview of a YouTube video, the picture of an
 * image, and an icon in the same frame for a link or another file. A picture that fails to load
 * falls back to the icon, so a row never shows a broken image.
 */
export function ResourceThumbnail({
  resource,
  size = "sm",
  className,
}: {
  resource: ResourceThumbnailData
  size?: keyof typeof sizes
  className?: string
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const media = mediaOf(resource)
  const dimensions = sizes[size]
  const picture = (media.kind === "video" || media.kind === "image") && media.src !== failedSrc
  // An uploaded file keeps the file icon, even when it is a picture that did not load.
  const FallbackIcon = resource.fileMimeType !== undefined ? FileTextIcon : Link2Icon

  return (
    <div
      aria-hidden
      className={cn(
        "relative flex aspect-square shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted text-muted-foreground",
        dimensions.frame,
        className,
      )}
    >
      {picture ? (
        <>
          <img
            src={media.src}
            alt=""
            loading="lazy"
            className="size-full object-cover"
            onError={() => setFailedSrc(media.src)}
          />
          {media.kind === "video" && (
            <div className="absolute inset-0 flex items-center justify-center">
              <div
                className={cn(
                  "flex items-center justify-center rounded-full bg-black/70 text-white",
                  dimensions.play,
                )}
              >
                <PlayIcon className={cn("translate-x-px fill-current", dimensions.playIcon)} />
              </div>
            </div>
          )}
        </>
      ) : (
        <FallbackIcon className={dimensions.icon} />
      )}
    </div>
  )
}
