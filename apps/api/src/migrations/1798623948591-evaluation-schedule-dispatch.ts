import type { MigrationInterface, QueryRunner } from "typeorm"

export class EvaluationScheduleDispatch1798623948591 implements MigrationInterface {
  name = "EvaluationScheduleDispatch1798623948591"

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "evaluation_schedule" ADD "pending_dispatch" jsonb`)
    await queryRunner.query(`ALTER TABLE "evaluation_schedule" ADD "last_revision" integer`)
    await queryRunner.query(
      `ALTER TABLE "evaluation_schedule" ADD "status" character varying NOT NULL DEFAULT 'waiting'`,
    )
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "evaluation_schedule" DROP COLUMN "status"`)
    await queryRunner.query(`ALTER TABLE "evaluation_schedule" DROP COLUMN "last_revision"`)
    await queryRunner.query(`ALTER TABLE "evaluation_schedule" DROP COLUMN "pending_dispatch"`)
  }
}
