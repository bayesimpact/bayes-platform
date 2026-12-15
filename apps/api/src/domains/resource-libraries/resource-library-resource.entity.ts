import { Column, Index, JoinColumn, ManyToOne, type Relation } from "typeorm"
import { ConnectEntity, ConnectEntityBase } from "@/common/entities/connect-entity"
import { Document } from "@/domains/documents/document.entity"
import type { ResourceLibrary } from "./resource-library.entity"

/** One resource of a library: a link, or a file the server stored as a `resourceLibrary` document. */
@Index(["resourceLibraryId", "position"])
@ConnectEntity("resource_library_resource")
export class ResourceLibraryResource extends ConnectEntityBase {
  @Column({ type: "uuid", name: "resource_library_id" })
  resourceLibraryId!: string

  @ManyToOne("ResourceLibrary", (library: ResourceLibrary) => library.resources, {
    nullable: false,
    onDelete: "CASCADE",
  })
  @JoinColumn({ name: "resource_library_id" })
  resourceLibrary!: Relation<ResourceLibrary>

  /** Order of the resource in its library, which is also the order the agent reads them in. */
  @Column({ type: "integer" })
  position!: number

  @Column({ type: "varchar" })
  title!: string

  @Column({ type: "text", default: "" })
  description!: string

  /** For the agent only: never shown to users. */
  @Column({ type: "text", name: "matching_hints", nullable: true })
  matchingHints!: string | null

  @Column({ type: "varchar", name: "link_type" })
  linkType!: "url" | "file"

  @Column({ type: "text", nullable: true })
  url!: string | null

  @Column({ type: "uuid", name: "document_id", nullable: true })
  documentId!: string | null

  /** The stored file of a `file` resource. The public file link signs this document's path only. */
  @ManyToOne(() => Document, { nullable: true, eager: true, onDelete: "RESTRICT" })
  @JoinColumn({ name: "document_id" })
  document!: Relation<Document> | null
}
