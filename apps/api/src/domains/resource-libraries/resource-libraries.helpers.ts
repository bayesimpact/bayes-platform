import type { ResourceDto } from "@bayes-platform/api-contracts"
import type { ResourceLibraryResource } from "./resource-library-resource.entity"

/** A resource as the API returns it. A file shows its id, name and type, never where it is stored. */
export function toResourceDto(resource: ResourceLibraryResource): ResourceDto {
  const isFile = resource.linkType === "file" && resource.document
  return {
    id: resource.id,
    title: resource.title,
    description: resource.description,
    ...(resource.matchingHints ? { matchingHints: resource.matchingHints } : {}),
    linkType: resource.linkType,
    ...(resource.linkType === "url" && resource.url ? { url: resource.url } : {}),
    ...(isFile && resource.document
      ? {
          file: {
            fileId: resource.document.id,
            fileName: resource.document.fileName,
            mimeType: resource.document.mimeType,
          },
        }
      : {}),
  }
}
