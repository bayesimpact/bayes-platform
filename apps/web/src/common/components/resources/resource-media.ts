/** Extracts a YouTube video id from common URL shapes, or null. */
export function getYouTubeId(link: string): string | null {
  const patterns = [
    /(?:youtube\.com\/watch\?(?:.*&)?v=)([\w-]{11})/,
    /(?:youtu\.be\/)([\w-]{11})/,
    /(?:youtube\.com\/(?:embed|shorts|live)\/)([\w-]{11})/,
  ]
  for (const pattern of patterns) {
    const match = link.match(pattern)
    if (match?.[1]) return match[1]
  }
  return null
}

export function hasImageExtension(link: string): boolean {
  return /\.(png|jpe?g|gif|webp|avif|bmp|svg)(\?.*)?$/i.test(link)
}

/** Our own public download endpoint — the target may be an image (rendered) or not (fallback). */
export function isResourceFileEndpoint(link: string): boolean {
  return /\/resource-libraries\/[^/]+\/resources\/[^/]+\/file$/.test(link)
}

export function youTubeThumbnailUrl(youTubeId: string, quality: "mq" | "hq"): string {
  return `https://img.youtube.com/vi/${youTubeId}/${quality}default.jpg`
}
