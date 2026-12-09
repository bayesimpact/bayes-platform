import type { MigrationInterface, QueryRunner } from "typeorm"

export class EvaluationConversationDatasetSubsets1796659286222 implements MigrationInterface {
  name = "EvaluationConversationDatasetSubsets1796659286222"

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "evaluation_conversation_dataset_subset" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP, "organization_id" uuid NOT NULL, "project_id" uuid NOT NULL, "evaluation_conversation_dataset_id" uuid NOT NULL, "name" character varying NOT NULL, CONSTRAINT "PK_7cc1fcb9400141ae24d7c0cec0e" PRIMARY KEY ("id"))`,
    )
    await queryRunner.query(
      `CREATE INDEX "IDX_92dc4dc9bb43babfa2bf8aa48a" ON "evaluation_conversation_dataset_subset" ("organization_id", "project_id", "evaluation_conversation_dataset_id") `,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_conversation_dataset_record" ADD "evaluation_conversation_dataset_subset_id" uuid`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_conversation_run" ADD "evaluation_conversation_dataset_subset_id" uuid`,
    )
    await queryRunner.query(
      `CREATE INDEX "IDX_54bb42ed3acd0b475518d65133" ON "evaluation_conversation_dataset_record" ("evaluation_conversation_dataset_subset_id") `,
    )
    await queryRunner.query(
      `CREATE INDEX "IDX_8c083e7f56325a0538a4b5abfd" ON "evaluation_conversation_run" ("evaluation_conversation_dataset_subset_id") `,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_conversation_dataset_subset" ADD CONSTRAINT "FK_f259fe37b123dc80a95511485c8" FOREIGN KEY ("evaluation_conversation_dataset_id") REFERENCES "evaluation_conversation_dataset"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_conversation_dataset_record" ADD CONSTRAINT "FK_54bb42ed3acd0b475518d65133f" FOREIGN KEY ("evaluation_conversation_dataset_subset_id") REFERENCES "evaluation_conversation_dataset_subset"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_conversation_run" ADD CONSTRAINT "FK_8c083e7f56325a0538a4b5abfd4" FOREIGN KEY ("evaluation_conversation_dataset_subset_id") REFERENCES "evaluation_conversation_dataset_subset"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    )
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "evaluation_conversation_run" DROP CONSTRAINT "FK_8c083e7f56325a0538a4b5abfd4"`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_conversation_dataset_record" DROP CONSTRAINT "FK_54bb42ed3acd0b475518d65133f"`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_conversation_dataset_subset" DROP CONSTRAINT "FK_f259fe37b123dc80a95511485c8"`,
    )
    await queryRunner.query(`DROP INDEX "public"."IDX_8c083e7f56325a0538a4b5abfd"`)
    await queryRunner.query(`DROP INDEX "public"."IDX_54bb42ed3acd0b475518d65133"`)
    await queryRunner.query(
      `ALTER TABLE "evaluation_conversation_run" DROP COLUMN "evaluation_conversation_dataset_subset_id"`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_conversation_dataset_record" DROP COLUMN "evaluation_conversation_dataset_subset_id"`,
    )
    await queryRunner.query(`DROP INDEX "public"."IDX_92dc4dc9bb43babfa2bf8aa48a"`)
    await queryRunner.query(`DROP TABLE "evaluation_conversation_dataset_subset"`)
  }
}
