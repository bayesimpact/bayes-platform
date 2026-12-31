import type { MigrationInterface, QueryRunner } from "typeorm"

export class EvaluationSchedule1798559984950 implements MigrationInterface {
  name = "EvaluationSchedule1798559984950"

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "evaluation_schedule" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP, "organization_id" uuid NOT NULL, "project_id" uuid NOT NULL, "agent_id" uuid NOT NULL, "created_by_id" uuid NOT NULL, "evaluation_conversation_dataset_id" uuid, "evaluation_conversation_dataset_subset_id" uuid, "evaluation_extraction_dataset_id" uuid, "configuration" jsonb NOT NULL, "next_run_at" TIMESTAMP WITH TIME ZONE NOT NULL, "last_agent_settings_id" uuid, "last_run_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_ad76a1cbcfd584a1a6b7460e268" PRIMARY KEY ("id"))`,
    )
    await queryRunner.query(
      `CREATE INDEX "IDX_5a2e00532742b1ee1421c68857" ON "evaluation_schedule" ("evaluation_conversation_dataset_id") `,
    )
    await queryRunner.query(
      `CREATE INDEX "IDX_86dbc6c361cd397b7e6fe9302b" ON "evaluation_schedule" ("evaluation_conversation_dataset_subset_id") `,
    )
    await queryRunner.query(
      `CREATE INDEX "IDX_b87e0eedea993c290747e00f43" ON "evaluation_schedule" ("evaluation_extraction_dataset_id") `,
    )
    await queryRunner.query(
      `CREATE INDEX "IDX_edde3818eca483cb8134d2686b" ON "evaluation_schedule" ("next_run_at") `,
    )
    await queryRunner.query(
      `CREATE INDEX "IDX_77ede2c03ac741254fad124cd0" ON "evaluation_schedule" ("organization_id", "project_id", "agent_id") `,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_schedule" ADD CONSTRAINT "FK_fda37bd658fc54232165e6f9a5d" FOREIGN KEY ("agent_id") REFERENCES "agent"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_schedule" ADD CONSTRAINT "FK_fe1183ae4ecc4a6295aca540306" FOREIGN KEY ("created_by_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_schedule" ADD CONSTRAINT "FK_5a2e00532742b1ee1421c688574" FOREIGN KEY ("evaluation_conversation_dataset_id") REFERENCES "evaluation_conversation_dataset"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_schedule" ADD CONSTRAINT "FK_86dbc6c361cd397b7e6fe9302bd" FOREIGN KEY ("evaluation_conversation_dataset_subset_id") REFERENCES "evaluation_conversation_dataset_subset"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_schedule" ADD CONSTRAINT "FK_b87e0eedea993c290747e00f438" FOREIGN KEY ("evaluation_extraction_dataset_id") REFERENCES "evaluation_extraction_dataset"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    )
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "evaluation_schedule" DROP CONSTRAINT "FK_b87e0eedea993c290747e00f438"`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_schedule" DROP CONSTRAINT "FK_86dbc6c361cd397b7e6fe9302bd"`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_schedule" DROP CONSTRAINT "FK_5a2e00532742b1ee1421c688574"`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_schedule" DROP CONSTRAINT "FK_fe1183ae4ecc4a6295aca540306"`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_schedule" DROP CONSTRAINT "FK_fda37bd658fc54232165e6f9a5d"`,
    )
    await queryRunner.query(`DROP INDEX "public"."IDX_77ede2c03ac741254fad124cd0"`)
    await queryRunner.query(`DROP INDEX "public"."IDX_edde3818eca483cb8134d2686b"`)
    await queryRunner.query(`DROP INDEX "public"."IDX_b87e0eedea993c290747e00f43"`)
    await queryRunner.query(`DROP INDEX "public"."IDX_86dbc6c361cd397b7e6fe9302b"`)
    await queryRunner.query(`DROP INDEX "public"."IDX_5a2e00532742b1ee1421c68857"`)
    await queryRunner.query(`DROP TABLE "evaluation_schedule"`)
  }
}
