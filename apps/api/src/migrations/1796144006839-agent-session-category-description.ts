import type { MigrationInterface, QueryRunner } from "typeorm"

/**
 * A conversation category of a project gets an optional description, read by the automatic
 * classification, and `project.agent_session_category.update` lets project owners and admins
 * change its name and description, as they already create and delete categories.
 *
 * Each change adds a revision of the category, with its author, and a classified conversation
 * points to the revision it was classified with. Existing categories start at revision 1, and
 * the conversations already classified point to it.
 */
export class AgentSessionCategoryDescription1796144006839 implements MigrationInterface {
  name = "AgentSessionCategoryDescription1796144006839"

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "project_agent_session_category" ADD "description" text`)
    await queryRunner.query(
      `ALTER TABLE "project_agent_session_category" ADD "revision" integer NOT NULL DEFAULT '1'`,
    )
    await queryRunner.query(
      `CREATE TABLE "project_agent_session_category_revision" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "project_agent_session_category_id" uuid NOT NULL, "revision" integer NOT NULL, "name" character varying NOT NULL, "description" text, "created_by_user_id" uuid, "created_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_ba8f105db3971101e1a9c286148" UNIQUE ("project_agent_session_category_id", "revision"), CONSTRAINT "PK_0ab784ce5ef2efec6ba25cdc440" PRIMARY KEY ("id"))`,
    )
    await queryRunner.query(
      `ALTER TABLE "project_agent_session_category_revision" ADD CONSTRAINT "FK_6e105a4a630f26f9e6613d15489" FOREIGN KEY ("project_agent_session_category_id") REFERENCES "project_agent_session_category"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    )
    await queryRunner.query(
      `ALTER TABLE "project_agent_session_category_revision" ADD CONSTRAINT "FK_5e4c9f57bbf6e396483c0083927" FOREIGN KEY ("created_by_user_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    )
    await queryRunner.query(
      `ALTER TABLE "conversation_agent_session_category" ADD "project_agent_session_category_revision_id" uuid`,
    )
    await queryRunner.query(
      `ALTER TABLE "conversation_agent_session_category" ADD CONSTRAINT "FK_5b872df4bb58d25ca819977eea6" FOREIGN KEY ("project_agent_session_category_revision_id") REFERENCES "project_agent_session_category_revision"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    )
    await queryRunner.query(
      `ALTER TABLE "public_agent_session_category" ADD "project_agent_session_category_revision_id" uuid`,
    )
    await queryRunner.query(
      `ALTER TABLE "public_agent_session_category" ADD CONSTRAINT "FK_c78b2df3ac69b9e9bf53f7c534e" FOREIGN KEY ("project_agent_session_category_revision_id") REFERENCES "project_agent_session_category_revision"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    )
    await queryRunner.query(`
      INSERT INTO "project_agent_session_category_revision"
        ("project_agent_session_category_id", "revision", "name", "description", "created_at")
      SELECT category.id, 1, category.name, category.description, category.created_at
      FROM "project_agent_session_category" AS category
    `)
    await queryRunner.query(`
      UPDATE "conversation_agent_session_category" AS session_category
      SET "project_agent_session_category_revision_id" = category_revision.id
      FROM "agent_session_category" AS agent_category
      JOIN "project_agent_session_category_revision" AS category_revision
        ON category_revision.project_agent_session_category_id =
          agent_category.project_agent_session_category_id
      WHERE agent_category.id = session_category.agent_session_category_id
    `)
    await queryRunner.query(`
      UPDATE "public_agent_session_category" AS session_category
      SET "project_agent_session_category_revision_id" = category_revision.id
      FROM "agent_session_category" AS agent_category
      JOIN "project_agent_session_category_revision" AS category_revision
        ON category_revision.project_agent_session_category_id =
          agent_category.project_agent_session_category_id
      WHERE agent_category.id = session_category.agent_session_category_id
    `)
    await queryRunner.query(`
      INSERT INTO "role_permission" ("role_id", "permission_key")
      SELECT role.id, permission.key
      FROM "role" AS role
      CROSS JOIN (
        VALUES ('project.agent_session_category.update'), ('project.agent_session_category.revision.read')
      ) AS permission(key)
      WHERE role.key IN ('project_owner', 'project_admin')
      ON CONFLICT ("role_id", "permission_key") DO NOTHING
    `)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM "role_permission" AS role_permission
      USING "role" AS role
      WHERE role_permission.role_id = role.id
        AND role.key IN ('project_owner', 'project_admin')
        AND role_permission.permission_key IN (
          'project.agent_session_category.update',
          'project.agent_session_category.revision.read'
        )
    `)
    await queryRunner.query(
      `ALTER TABLE "public_agent_session_category" DROP CONSTRAINT "FK_c78b2df3ac69b9e9bf53f7c534e"`,
    )
    await queryRunner.query(
      `ALTER TABLE "public_agent_session_category" DROP COLUMN "project_agent_session_category_revision_id"`,
    )
    await queryRunner.query(
      `ALTER TABLE "conversation_agent_session_category" DROP CONSTRAINT "FK_5b872df4bb58d25ca819977eea6"`,
    )
    await queryRunner.query(
      `ALTER TABLE "conversation_agent_session_category" DROP COLUMN "project_agent_session_category_revision_id"`,
    )
    await queryRunner.query(
      `ALTER TABLE "project_agent_session_category_revision" DROP CONSTRAINT "FK_5e4c9f57bbf6e396483c0083927"`,
    )
    await queryRunner.query(
      `ALTER TABLE "project_agent_session_category_revision" DROP CONSTRAINT "FK_6e105a4a630f26f9e6613d15489"`,
    )
    await queryRunner.query(`DROP TABLE "project_agent_session_category_revision"`)
    await queryRunner.query(`ALTER TABLE "project_agent_session_category" DROP COLUMN "revision"`)
    await queryRunner.query(
      `ALTER TABLE "project_agent_session_category" DROP COLUMN "description"`,
    )
  }
}
