import type { MigrationInterface, QueryRunner } from "typeorm"

/**
 * The voice of an agent version: the speech model that transcribes a dictation and the one that
 * reads the replies aloud, each a model of the platform or one the workspace added. Null leaves
 * the task off, so every existing version starts without voice.
 */
export class AgentVoiceModels1797608597877 implements MigrationInterface {
  name = "AgentVoiceModels1797608597877"

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "agent_settings" ADD "dictation_model" character varying`)
    await queryRunner.query(`ALTER TABLE "agent_settings" ADD "dictation_custom_model_id" uuid`)
    await queryRunner.query(`ALTER TABLE "agent_settings" ADD "read_aloud_model" character varying`)
    await queryRunner.query(`ALTER TABLE "agent_settings" ADD "read_aloud_custom_model_id" uuid`)
    await queryRunner.query(
      `ALTER TABLE "agent_settings" ADD CONSTRAINT "FK_a0fd8d9d077de94effab731bef7" FOREIGN KEY ("dictation_custom_model_id") REFERENCES "custom_model"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    )
    await queryRunner.query(
      `ALTER TABLE "agent_settings" ADD CONSTRAINT "FK_6bdcc5ec17bc807ed614661de75" FOREIGN KEY ("read_aloud_custom_model_id") REFERENCES "custom_model"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    )
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "agent_settings" DROP CONSTRAINT "FK_6bdcc5ec17bc807ed614661de75"`,
    )
    await queryRunner.query(
      `ALTER TABLE "agent_settings" DROP CONSTRAINT "FK_a0fd8d9d077de94effab731bef7"`,
    )
    await queryRunner.query(`ALTER TABLE "agent_settings" DROP COLUMN "read_aloud_custom_model_id"`)
    await queryRunner.query(`ALTER TABLE "agent_settings" DROP COLUMN "read_aloud_model"`)
    await queryRunner.query(`ALTER TABLE "agent_settings" DROP COLUMN "dictation_custom_model_id"`)
    await queryRunner.query(`ALTER TABLE "agent_settings" DROP COLUMN "dictation_model"`)
  }
}
