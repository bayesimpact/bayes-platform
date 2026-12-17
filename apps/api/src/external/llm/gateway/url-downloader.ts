import {
  DEFAULT_MAX_DOWNLOAD_SIZE,
  DownloadError,
  readResponseWithSizeLimit,
  validateDownloadUrl,
} from "@ai-sdk/provider-utils"

export type DownloadedFile = {
  data: Uint8Array
  /** The `content-type` the server sent, when it sent one. */
  mediaType?: string
}

const MAX_REDIRECTS = 10

/**
 * Downloads the file behind a URL, for a model that does not read that URL
 * itself (MedGemma only reads images on Google Cloud Storage). Only public
 * http(s) addresses are followed, redirects included: a URL that points to a
 * private network is refused.
 */
export class UrlDownloader {
  constructor(
    private readonly fetch: typeof globalThis.fetch = (input, init) =>
      globalThis.fetch(input, init),
    private readonly maxBytes = DEFAULT_MAX_DOWNLOAD_SIZE,
  ) {}

  async download(url: URL): Promise<DownloadedFile> {
    const urlText = url.toString()
    try {
      let currentUrl = urlText
      for (let redirects = 0; ; redirects++) {
        validateDownloadUrl(currentUrl)
        const response = await this.fetch(currentUrl, { redirect: "manual" })
        const location = response.headers.get("location")
        if (response.status >= 300 && response.status < 400 && location) {
          await response.body?.cancel()
          if (redirects >= MAX_REDIRECTS) {
            throw new DownloadError({ url: urlText, message: "Too many redirects" })
          }
          currentUrl = new URL(location, currentUrl).toString()
          continue
        }
        if (!response.ok) {
          await response.body?.cancel()
          throw new DownloadError({
            url: urlText,
            statusCode: response.status,
            statusText: response.statusText,
          })
        }
        const data = await readResponseWithSizeLimit({
          response,
          url: urlText,
          maxBytes: this.maxBytes,
        })
        return { data, mediaType: response.headers.get("content-type") ?? undefined }
      }
    } catch (error) {
      if (DownloadError.isInstance(error)) throw error
      throw new DownloadError({ url: urlText, cause: error })
    }
  }
}

const IMAGE_SIGNATURES: { mediaType: string; bytesPrefix: (number | null)[] }[] = [
  { mediaType: "image/gif", bytesPrefix: [0x47, 0x49, 0x46] },
  { mediaType: "image/png", bytesPrefix: [0x89, 0x50, 0x4e, 0x47] },
  { mediaType: "image/jpeg", bytesPrefix: [0xff, 0xd8] },
  {
    mediaType: "image/webp",
    bytesPrefix: [0x52, 0x49, 0x46, 0x46, null, null, null, null, 0x57, 0x45, 0x42, 0x50],
  },
  { mediaType: "image/bmp", bytesPrefix: [0x42, 0x4d] },
  { mediaType: "image/tiff", bytesPrefix: [0x49, 0x49, 0x2a, 0x00] },
  { mediaType: "image/tiff", bytesPrefix: [0x4d, 0x4d, 0x00, 0x2a] },
]

/** The media type of an image, read from its first bytes. Undefined for an unknown format. */
export function detectImageMediaType(data: Uint8Array): string | undefined {
  return IMAGE_SIGNATURES.find(
    ({ bytesPrefix }) =>
      data.length >= bytesPrefix.length &&
      bytesPrefix.every((byte, index) => byte === null || data[index] === byte),
  )?.mediaType
}
