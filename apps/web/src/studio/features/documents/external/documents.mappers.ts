import type { DocumentDto } from "@bayes-platform/api-contracts"
import type { Document } from "../documents.models"

export function fromDocumentDto(dto: DocumentDto): Document {
  return {
    content: dto.content,
    createdAt: dto.createdAt,
    deletedAt: dto.deletedAt,
    fileName: dto.fileName,
    id: dto.id,
    language: dto.language,
    mimeType: dto.mimeType,
    projectId: dto.projectId,
    size: dto.size,
    storageRelativePath: dto.storageRelativePath,
    sourceType: dto.sourceType,
    sourceUrl: dto.sourceUrl,
    embeddingStatus: dto.embeddingStatus,
    embeddingError: dto.embeddingError ?? null,
    title: dto.title,
    updatedAt: dto.updatedAt,
    tagIds: dto.tagIds,
  }
}

/** Sends the file bytes straight to the storage URL a presign call returned. */
export async function putFileToSignedUrl({
  uploadUrl,
  file,
}: {
  uploadUrl: string
  file: File
}): Promise<void> {
  const response = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": file.type },
    body: file,
  })
  // `fetch` resolves on a refusal too (expired URL, wrong size or type): fail the upload then.
  if (!response.ok) {
    throw new Error(`Upload failed with status ${response.status}`)
  }
}
