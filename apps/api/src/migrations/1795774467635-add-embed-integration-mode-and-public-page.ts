import type { MigrationInterface, QueryRunner } from "typeorm"

export class AddEmbedIntegrationModeAndPublicPage1795774467635 implements MigrationInterface {
  name = "AddEmbedIntegrationModeAndPublicPage1795774467635"

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "agent_embed_config" ADD "integration_mode" character varying(20) NOT NULL DEFAULT 'widget'`,
    )
    await queryRunner.query(
      `ALTER TABLE "agent_embed_config" ADD "is_public_page_enabled" boolean NOT NULL DEFAULT false`,
    )
    // Not generated: existing configurations keep what they do today.
    // A filled list only ever worked for direct API calls: it blocked the widget everywhere.
    await queryRunner.query(
      `UPDATE "agent_embed_config" SET "integration_mode" = 'api' WHERE jsonb_array_length("allowed_origins") > 0`,
    )
    // The public page existed as soon as the integration was enabled: pages in use stay open.
    await queryRunner.query(
      `UPDATE "agent_embed_config" SET "is_public_page_enabled" = true WHERE "is_enabled" = true AND "integration_mode" = 'widget'`,
    )
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "agent_embed_config" DROP COLUMN "is_public_page_enabled"`)
    await queryRunner.query(`ALTER TABLE "agent_embed_config" DROP COLUMN "integration_mode"`)
  }
}
