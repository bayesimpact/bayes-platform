import { Column, JoinColumn, JoinTable, ManyToMany, ManyToOne, type Relation } from "typeorm"
import { ConnectEntity, ConnectEntityBase } from "@/common/entities/connect-entity"
import { Project } from "@/domains/projects/project.entity"
import { DocumentSource } from "./sources/document-source.entity"
import type { DocumentTag } from "./tags/document-tag.entity"

@ConnectEntity("document")
export class Document extends ConnectEntityBase {
  @ManyToOne(
    () => Project,
    (project) => project.documents,
  )
  @JoinColumn({ name: "project_id" })
  project!: Relation<Project>

  @Column({ name: "title", nullable: false })
  title!: string // can be different from the file name OR be the same OR be empty

  @Column({ name: "content", nullable: true })
  content!: string

  @Column({ name: "file_name", nullable: true })
  fileName!: string // The original name of the file as it is stored

  @Column({ name: "language", nullable: false, default: "en" })
  language!: string

  @Column({ name: "mime_type", nullable: false })
  mimeType!: string

  @Column({ name: "size", nullable: true })
  size!: number // Size in bytes

  @Column({ name: "storage_relative_path", nullable: true })
  storageRelativePath!: string

  @Column({ name: "source_url", type: "text", nullable: true })
  sourceUrl!: string | null

  @Column({ name: "source_type", nullable: false })
  sourceType!:
    | "project"
    | "extraction" // is the input an extraction run reads (pdf, csv...)
    | "evaluationExtractionRun"
    | "agentCsvExtractionRun" // is the output an extraction run produces (usually a CSV file).
    | "webCrawl" // legacy: one document per crawled site, pages as JSON in content; migrated to document sources by a maintenance job
    | "app" // created through the apps documents API; retrieved with project documents, hidden from the studio library
    | "resourceLibrary" // the file of a resource library resource: the only documents the public file link serves

  @Column({ type: "uuid", name: "user_id", nullable: true })
  userId!: string | null

  @Column({ name: "embedding_status", nullable: false, default: "pending" })
  embeddingStatus!: "pending" | "queued" | "processing" | "completed" | "failed"

  @Column({ name: "embedding_error", type: "text", nullable: true })
  embeddingError!: string | null

  @Column({ name: "extraction_engine", type: "varchar", nullable: true })
  extractionEngine!: string | null

  @Column({ name: "upload_status", nullable: false, default: "uploaded" })
  uploadStatus!: "pending" | "uploaded"

  /** Rendered PNG page count in the bucket (derived/{id}/page-{n}.png); null = not rendered. PDFs only. */
  @Column({ type: "integer", name: "pdf_page_count", nullable: true })
  pdfPageCount!: number | null

  @ManyToMany("DocumentTag", (tag: DocumentTag) => tag.documents)
  @JoinTable({
    name: "document_document_tag",
    joinColumn: { name: "document_id", referencedColumnName: "id" },
    inverseJoinColumn: { name: "document_tag_id", referencedColumnName: "id" },
  })
  tags!: DocumentTag[]

  @Column({ type: "uuid", name: "document_source_id", nullable: true })
  documentSourceId!: string | null

  // Nullable. Internal writers leave this unset. Deleting a source must not delete documents.
  @ManyToOne(
    () => DocumentSource,
    (documentSource) => documentSource.documents,
    { nullable: true, onDelete: "RESTRICT" },
  )
  @JoinColumn({ name: "document_source_id" })
  documentSource!: DocumentSource | null
}
