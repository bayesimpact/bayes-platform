import type { MigrationInterface, QueryRunner } from "typeorm"

/**
 * The evaluators of a project see the instructions for the judge that they saved, and save new
 * ones: `evaluation.judge_instruction.read` and `evaluation.judge_instruction.create` on
 * `project_evaluator`. No schema change, role_permission rows only.
 */
export class EvaluationJudgeInstructionPermissions1796389330058 implements MigrationInterface {
  name = "EvaluationJudgeInstructionPermissions1796389330058"

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO "role_permission" ("role_id", "permission_key")
      SELECT role.id, grant_row.permission_key
      FROM "role" AS role
      JOIN (
        VALUES
          ('project_evaluator', 'evaluation.judge_instruction.read'),
          ('project_evaluator', 'evaluation.judge_instruction.create')
      ) AS grant_row (role_key, permission_key) ON grant_row.role_key = role.key
      ON CONFLICT ("role_id", "permission_key") DO NOTHING
    `)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM "role_permission" AS role_permission
      USING "role" AS role
      WHERE role_permission.role_id = role.id
        AND role.key = 'project_evaluator'
        AND role_permission.permission_key IN (
          'evaluation.judge_instruction.read',
          'evaluation.judge_instruction.create'
        )
    `)
  }
}
