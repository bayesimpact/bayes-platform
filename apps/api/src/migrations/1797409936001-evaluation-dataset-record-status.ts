import type { MigrationInterface, QueryRunner } from "typeorm"

export class EvaluationDatasetRecordStatus1797409936001 implements MigrationInterface {
  name = "EvaluationDatasetRecordStatus1797409936001"

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "evaluation_conversation_dataset_record" ADD "status" character varying NOT NULL DEFAULT 'draft'`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_conversation_dataset_record" ADD "origin" character varying`,
    )
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "evaluation_conversation_dataset_record" DROP COLUMN "origin"`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_conversation_dataset_record" DROP COLUMN "status"`,
    )
  }
}
