import type { MigrationInterface, QueryRunner } from "typeorm"

export class ProjectConversationStorage1798275402771 implements MigrationInterface {
  name = "ProjectConversationStorage1798275402771"

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "project" ADD "conversation_storage" character varying NOT NULL DEFAULT 'keep'`,
    )
    await queryRunner.query(
      `ALTER TABLE "public_agent_session" ADD "counters_only" boolean NOT NULL DEFAULT false`,
    )
    await queryRunner.query(
      `CREATE INDEX "IDX_public_agent_session_counters_only_due" ON "public_agent_session" ("last_activity_at") WHERE "counters_only" AND "purged_at" IS NULL`,
    )
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."IDX_public_agent_session_counters_only_due"`)
    await queryRunner.query(`ALTER TABLE "public_agent_session" DROP COLUMN "counters_only"`)
    await queryRunner.query(`ALTER TABLE "project" DROP COLUMN "conversation_storage"`)
  }
}
