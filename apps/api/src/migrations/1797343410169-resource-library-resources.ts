import { randomUUID } from "node:crypto"
import { Logger } from "@nestjs/common"
import type { MigrationInterface, QueryRunner } from "typeorm"

type LegacyResource = {
  id?: unknown
  title?: unknown
  description?: unknown
  matchingHints?: unknown
  linkType?: unknown
  url?: unknown
  file?: { storageRelativePath?: unknown; fileName?: unknown; mimeType?: unknown } | null
}

type LegacyLibrary = {
  id: string
  organization_id: string
  project_id: string
  resources: LegacyResource[] | null
}

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"
const UUID_PATTERN = new RegExp(`^${UUID}$`, "i")

/**
 * Moves the resources of a library from its `resources` JSON column to rows, and the file of a
 * resource from a storage path the client sent to a `resourceLibrary` document the server owns.
 *
 * A stored path came from the client, so it is checked before it becomes a document. It is kept
 * only when it is exactly `<organization>/<project>/<uuid>.<extension>` of the library's own
 * organization and project (no other organization or project, no `..`, no sub-folder), and when
 * no document, conversation attachment or evaluation dataset file already owns that path or that
 * id. A resource that fails is moved without its file, so its public link answers 404, and is
 * logged: nothing is deleted.
 */
export class ResourceLibraryResources1797343410169 implements MigrationInterface {
  name = "ResourceLibraryResources1797343410169"

  private readonly logger = new Logger(ResourceLibraryResources1797343410169.name)

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "resource_library_resource" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP, "organization_id" uuid NOT NULL, "project_id" uuid NOT NULL, "resource_library_id" uuid NOT NULL, "position" integer NOT NULL, "title" character varying NOT NULL, "description" text NOT NULL DEFAULT '', "matching_hints" text, "link_type" character varying NOT NULL, "url" text, "document_id" uuid, CONSTRAINT "PK_a25273672fb98729d9197c5738c" PRIMARY KEY ("id"))`,
    )
    await queryRunner.query(
      `CREATE INDEX "IDX_119f40aa02aab8a4e3fc104d16" ON "resource_library_resource" ("organization_id", "project_id") `,
    )
    await queryRunner.query(
      `CREATE INDEX "IDX_eb82acf79d052d7f53c8f9a0f9" ON "resource_library_resource" ("resource_library_id", "position") `,
    )
    await queryRunner.query(
      `ALTER TABLE "resource_library_resource" ADD CONSTRAINT "FK_01a2e32e76f6765a1eb13f1daef" FOREIGN KEY ("resource_library_id") REFERENCES "resource_library"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    )
    await queryRunner.query(
      `ALTER TABLE "resource_library_resource" ADD CONSTRAINT "FK_c8583e407d12fb109cccf088dd1" FOREIGN KEY ("document_id") REFERENCES "document"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    )

    await this.moveResourcesToRows(queryRunner)

    await queryRunner.query(`ALTER TABLE "resource_library" DROP COLUMN "resources"`)
  }

  private async moveResourcesToRows(queryRunner: QueryRunner): Promise<void> {
    const libraries: LegacyLibrary[] = await queryRunner.query(
      `SELECT "id", "organization_id", "project_id", "resources" FROM "resource_library"`,
    )
    const usedResourceIds = new Set<string>()
    let refusedFiles = 0

    for (const library of libraries) {
      const resources = Array.isArray(library.resources) ? library.resources : []
      for (const [position, resource] of resources.entries()) {
        const legacyId = typeof resource.id === "string" ? resource.id.toLowerCase() : ""
        const resourceId =
          UUID_PATTERN.test(legacyId) && !usedResourceIds.has(legacyId) ? legacyId : randomUUID()
        usedResourceIds.add(resourceId)

        const isFile = resource.linkType === "file"
        const documentId = isFile
          ? await this.adoptFile(queryRunner, library, resourceId, resource.file)
          : null
        if (isFile && !documentId) refusedFiles += 1

        await queryRunner.query(
          `INSERT INTO "resource_library_resource" ("id", "organization_id", "project_id", "resource_library_id", "position", "title", "description", "matching_hints", "link_type", "url", "document_id") VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
          [
            resourceId,
            library.organization_id,
            library.project_id,
            library.id,
            position,
            asText(resource.title) ?? "",
            asText(resource.description) ?? "",
            asText(resource.matchingHints),
            isFile ? "file" : "url",
            isFile ? null : asText(resource.url),
            documentId,
          ],
        )
      }
    }

    if (refusedFiles > 0) {
      this.logger.warn(
        `${refusedFiles} resource file(s) were not kept: see the lines above. Their resources stay, without a file.`,
      )
    }
  }

  /**
   * Returns the id of the document that now owns the file of a resource, or null when the stored
   * path cannot be trusted.
   */
  private async adoptFile(
    queryRunner: QueryRunner,
    library: LegacyLibrary,
    resourceId: string,
    file: LegacyResource["file"],
  ): Promise<string | null> {
    const storagePath = asText(file?.storageRelativePath) ?? ""
    const refuse = (reason: string): null => {
      this.logger.warn(
        `Resource file not kept (${reason}): library ${library.id}, resource ${resourceId}, path ${JSON.stringify(storagePath)}`,
      )
      return null
    }

    // The exact shape the server gives a stored file, in the library's own organization and
    // project. It leaves no room for another prefix, a `..` segment or a sub-folder.
    const ownFile = new RegExp(
      `^${library.organization_id}/${library.project_id}/(${UUID})\\.[A-Za-z0-9]+$`,
      "i",
    )
    const match = ownFile.exec(storagePath)
    if (!match?.[1]) return refuse("not a file of the library's own project")
    const documentId = match[1].toLowerCase()

    const owners: Array<{ owner: string }> = await queryRunner.query(
      `SELECT 'document' AS "owner" FROM "document" WHERE ("id" = $1 OR "storage_relative_path" = $2) AND "source_type" <> 'resourceLibrary'
       UNION ALL
       SELECT 'conversation attachment' FROM "agent_message_attachment_document" WHERE "id" = $1 OR "storage_relative_path" = $2
       UNION ALL
       SELECT 'evaluation dataset file' FROM "evaluation_extraction_dataset_document" WHERE "id" = $1 OR "storage_relative_path" = $2
       LIMIT 1`,
      [documentId, storagePath],
    )
    if (owners[0]) return refuse(`the path belongs to a ${owners[0].owner}`)

    const fileName = asText(file?.fileName) ?? "file"
    // A file two resources share keeps one document.
    await queryRunner.query(
      `INSERT INTO "document" ("id", "organization_id", "project_id", "title", "file_name", "mime_type", "storage_relative_path", "source_type", "upload_status") VALUES ($1, $2, $3, $4, $4, $5, $6, 'resourceLibrary', 'uploaded') ON CONFLICT ("id") DO NOTHING`,
      [
        documentId,
        library.organization_id,
        library.project_id,
        fileName,
        asText(file?.mimeType) ?? "application/octet-stream",
        storagePath,
      ],
    )
    return documentId
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "resource_library" ADD "resources" jsonb NOT NULL DEFAULT '[]'`,
    )
    // A resource that lost its file in `up` comes back as a file resource with no file.
    await queryRunner.query(
      `UPDATE "resource_library" SET "resources" = "rows"."resources" FROM (
         SELECT "resource"."resource_library_id", jsonb_agg(
           jsonb_strip_nulls(jsonb_build_object(
             'id', "resource"."id",
             'title', "resource"."title",
             'description', "resource"."description",
             'matchingHints', "resource"."matching_hints",
             'linkType', "resource"."link_type",
             'url', "resource"."url",
             'file', CASE WHEN "document"."id" IS NULL THEN NULL ELSE jsonb_build_object(
               'storageRelativePath', "document"."storage_relative_path",
               'fileName', "document"."file_name",
               'mimeType', "document"."mime_type"
             ) END
           )) ORDER BY "resource"."position"
         ) AS "resources"
         FROM "resource_library_resource" "resource"
         LEFT JOIN "document" ON "document"."id" = "resource"."document_id"
         GROUP BY "resource"."resource_library_id"
       ) "rows" WHERE "rows"."resource_library_id" = "resource_library"."id"`,
    )
    await queryRunner.query(
      `ALTER TABLE "resource_library_resource" DROP CONSTRAINT "FK_c8583e407d12fb109cccf088dd1"`,
    )
    await queryRunner.query(
      `ALTER TABLE "resource_library_resource" DROP CONSTRAINT "FK_01a2e32e76f6765a1eb13f1daef"`,
    )
    await queryRunner.query(`DROP INDEX "public"."IDX_eb82acf79d052d7f53c8f9a0f9"`)
    await queryRunner.query(`DROP INDEX "public"."IDX_119f40aa02aab8a4e3fc104d16"`)
    await queryRunner.query(`DROP TABLE "resource_library_resource"`)
    await queryRunner.query(`DELETE FROM "document" WHERE "source_type" = 'resourceLibrary'`)
  }
}

function asText(value: unknown): string | null {
  return typeof value === "string" ? value : null
}
