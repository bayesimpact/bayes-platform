import type { MigrationInterface, QueryRunner } from "typeorm"

export class EvaluationConversationRunDescription1796641801605 implements MigrationInterface {
  name = "EvaluationConversationRunDescription1796641801605"

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "evaluation_conversation_run" ADD "description" text`)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "evaluation_conversation_run" DROP COLUMN "description"`)
  }
}
