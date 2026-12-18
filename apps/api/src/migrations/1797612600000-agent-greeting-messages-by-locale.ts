import type { MigrationInterface, QueryRunner } from "typeorm"

export class AgentGreetingMessagesByLocale1797612600000 implements MigrationInterface {
  name = "AgentGreetingMessagesByLocale1797612600000"

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "agent_settings" ADD "greeting_messages_by_locale" jsonb`)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "agent_settings" DROP COLUMN "greeting_messages_by_locale"`,
    )
  }
}
