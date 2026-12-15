import type {
  CreateResourceDto,
  ResourceDto,
  ResourceFileDto,
  ResourceLibraryDto,
} from "@bayes-platform/api-contracts"

export type ResourceLibrary = ResourceLibraryDto

export type Resource = ResourceDto

// Editable resource fields without the server-managed id, used for add/update payloads.
export type ResourceFields = CreateResourceDto

export type ResourceFile = ResourceFileDto

// A resource while its form is open. The form keeps only what the API takes for a file, its id:
// the name is there for a file already saved or just uploaded.
export type ResourceLinkDraft = Omit<Resource, "file"> & {
  file?: Pick<ResourceFile, "fileId"> & Partial<ResourceFile>
}
