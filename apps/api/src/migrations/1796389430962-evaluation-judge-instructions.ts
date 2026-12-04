import type { MigrationInterface, QueryRunner } from "typeorm"

export class EvaluationJudgeInstructions1796389430962 implements MigrationInterface {
  name = "EvaluationJudgeInstructions1796389430962"

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "evaluation_judge_instruction" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP, "organization_id" uuid NOT NULL, "project_id" uuid NOT NULL, "content" text NOT NULL, "created_by_user_id" uuid, CONSTRAINT "PK_95c35d00dde39c45827b33e85ac" PRIMARY KEY ("id"))`,
    )
    await queryRunner.query(
      `CREATE INDEX "IDX_8922c725f7f3cb3d469ab0f532" ON "evaluation_judge_instruction" ("organization_id", "project_id") `,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_conversation_run" ADD "judge_instruction_id" uuid`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_judge_instruction" ADD CONSTRAINT "FK_ba1de4a45e4ee13cb8008283ddb" FOREIGN KEY ("created_by_user_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_conversation_run" ADD CONSTRAINT "FK_115dea4e2c908d1621e717c8db7" FOREIGN KEY ("judge_instruction_id") REFERENCES "evaluation_judge_instruction"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    )
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "evaluation_conversation_run" DROP CONSTRAINT "FK_115dea4e2c908d1621e717c8db7"`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_judge_instruction" DROP CONSTRAINT "FK_ba1de4a45e4ee13cb8008283ddb"`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_conversation_run" DROP COLUMN "judge_instruction_id"`,
    )
    await queryRunner.query(`DROP INDEX "public"."IDX_8922c725f7f3cb3d469ab0f532"`)
    await queryRunner.query(`DROP TABLE "evaluation_judge_instruction"`)
  }
}
