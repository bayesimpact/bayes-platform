import type { MigrationInterface, QueryRunner } from "typeorm"

export class AgentDocumentTagFilter1797863185948 implements MigrationInterface {
  name = "AgentDocumentTagFilter1797863185948"

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "agent_settings" ADD "document_tag_filter" jsonb`)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "agent_settings" DROP COLUMN "document_tag_filter"`)
  }
}
