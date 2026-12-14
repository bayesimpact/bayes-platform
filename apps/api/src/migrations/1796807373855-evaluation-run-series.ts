import type { MigrationInterface, QueryRunner } from "typeorm"

export class EvaluationRunSeries1796807373855 implements MigrationInterface {
  name = "EvaluationRunSeries1796807373855"

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "evaluation_extraction_run_series" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP, "organization_id" uuid NOT NULL, "project_id" uuid NOT NULL, "evaluation_extraction_dataset_id" uuid NOT NULL, "agent_id" uuid NOT NULL, "agent_settings_id" uuid NOT NULL, "key_mapping" jsonb NOT NULL, "repetitions" integer NOT NULL, "record_limit" integer, "description" text, "created_by_id" uuid, "dataset_record_ids" jsonb NOT NULL, CONSTRAINT "PK_72c6317e4c9b38990ab95169915" PRIMARY KEY ("id"))`,
    )
    await queryRunner.query(
      `CREATE INDEX "IDX_144487a33c26b22fd07fea063f" ON "evaluation_extraction_run_series" ("organization_id", "project_id") `,
    )
    await queryRunner.query(
      `CREATE TABLE "evaluation_conversation_run_series" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP, "organization_id" uuid NOT NULL, "project_id" uuid NOT NULL, "evaluation_conversation_dataset_id" uuid NOT NULL, "evaluation_conversation_dataset_subset_id" uuid, "agent_id" uuid NOT NULL, "agent_settings_id" uuid NOT NULL, "repetitions" integer NOT NULL, "record_limit" integer, "judge_model" character varying NOT NULL DEFAULT 'gemini-2.5-flash', "judge_instructions" text, "judge_instruction_id" uuid, "description" text, "created_by_id" uuid, "dataset_record_ids" jsonb NOT NULL, CONSTRAINT "PK_ccc9f50ea4023fd58d066865b4c" PRIMARY KEY ("id"))`,
    )
    await queryRunner.query(
      `CREATE INDEX "IDX_4d4b30ed7bf8dfb940c1b8222d" ON "evaluation_conversation_run_series" ("evaluation_conversation_dataset_subset_id") `,
    )
    await queryRunner.query(
      `CREATE INDEX "IDX_98c42c49cc1ab62a30f4beaa98" ON "evaluation_conversation_run_series" ("organization_id", "project_id") `,
    )
    await queryRunner.query(`ALTER TABLE "evaluation_extraction_run" ADD "series_id" uuid`)
    await queryRunner.query(`ALTER TABLE "evaluation_extraction_run" ADD "series_position" integer`)
    await queryRunner.query(`ALTER TABLE "evaluation_conversation_run" ADD "series_id" uuid`)
    await queryRunner.query(
      `ALTER TABLE "evaluation_conversation_run" ADD "series_position" integer`,
    )
    await queryRunner.query(
      `CREATE INDEX "IDX_72c6317e4c9b38990ab9516991" ON "evaluation_extraction_run" ("series_id") `,
    )
    await queryRunner.query(
      `CREATE INDEX "IDX_ccc9f50ea4023fd58d066865b4" ON "evaluation_conversation_run" ("series_id") `,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_extraction_run" ADD CONSTRAINT "FK_72c6317e4c9b38990ab95169915" FOREIGN KEY ("series_id") REFERENCES "evaluation_extraction_run_series"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_extraction_run_series" ADD CONSTRAINT "FK_cd258d5634f9a0e2eab7392d948" FOREIGN KEY ("evaluation_extraction_dataset_id") REFERENCES "evaluation_extraction_dataset"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_extraction_run_series" ADD CONSTRAINT "FK_f9e151e1845229c19428a5cc04e" FOREIGN KEY ("agent_id") REFERENCES "agent"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_extraction_run_series" ADD CONSTRAINT "FK_5beae4f7ac8b33b06c8a4431cea" FOREIGN KEY ("agent_settings_id") REFERENCES "agent_settings"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_extraction_run_series" ADD CONSTRAINT "FK_38e00f221c1e49a2ce938fd1f20" FOREIGN KEY ("created_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_conversation_run" ADD CONSTRAINT "FK_ccc9f50ea4023fd58d066865b4c" FOREIGN KEY ("series_id") REFERENCES "evaluation_conversation_run_series"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_conversation_run_series" ADD CONSTRAINT "FK_39f2c041c1ce82e547b7eac29f1" FOREIGN KEY ("evaluation_conversation_dataset_id") REFERENCES "evaluation_conversation_dataset"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_conversation_run_series" ADD CONSTRAINT "FK_4d4b30ed7bf8dfb940c1b8222dc" FOREIGN KEY ("evaluation_conversation_dataset_subset_id") REFERENCES "evaluation_conversation_dataset_subset"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_conversation_run_series" ADD CONSTRAINT "FK_40d4092a0e1ddb64ad4065c4f1a" FOREIGN KEY ("agent_id") REFERENCES "agent"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_conversation_run_series" ADD CONSTRAINT "FK_7583d525f413c428ba91b4bfefd" FOREIGN KEY ("agent_settings_id") REFERENCES "agent_settings"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_conversation_run_series" ADD CONSTRAINT "FK_b2ac4c551c6fb44dd724e1e207a" FOREIGN KEY ("judge_instruction_id") REFERENCES "evaluation_judge_instruction"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_conversation_run_series" ADD CONSTRAINT "FK_e3d83ea55ef008fa97358781c57" FOREIGN KEY ("created_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    )
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "evaluation_conversation_run_series" DROP CONSTRAINT "FK_e3d83ea55ef008fa97358781c57"`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_conversation_run_series" DROP CONSTRAINT "FK_b2ac4c551c6fb44dd724e1e207a"`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_conversation_run_series" DROP CONSTRAINT "FK_7583d525f413c428ba91b4bfefd"`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_conversation_run_series" DROP CONSTRAINT "FK_40d4092a0e1ddb64ad4065c4f1a"`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_conversation_run_series" DROP CONSTRAINT "FK_4d4b30ed7bf8dfb940c1b8222dc"`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_conversation_run_series" DROP CONSTRAINT "FK_39f2c041c1ce82e547b7eac29f1"`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_conversation_run" DROP CONSTRAINT "FK_ccc9f50ea4023fd58d066865b4c"`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_extraction_run_series" DROP CONSTRAINT "FK_38e00f221c1e49a2ce938fd1f20"`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_extraction_run_series" DROP CONSTRAINT "FK_5beae4f7ac8b33b06c8a4431cea"`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_extraction_run_series" DROP CONSTRAINT "FK_f9e151e1845229c19428a5cc04e"`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_extraction_run_series" DROP CONSTRAINT "FK_cd258d5634f9a0e2eab7392d948"`,
    )
    await queryRunner.query(
      `ALTER TABLE "evaluation_extraction_run" DROP CONSTRAINT "FK_72c6317e4c9b38990ab95169915"`,
    )
    await queryRunner.query(`DROP INDEX "public"."IDX_ccc9f50ea4023fd58d066865b4"`)
    await queryRunner.query(`DROP INDEX "public"."IDX_72c6317e4c9b38990ab9516991"`)
    await queryRunner.query(
      `ALTER TABLE "evaluation_conversation_run" DROP COLUMN "series_position"`,
    )
    await queryRunner.query(`ALTER TABLE "evaluation_conversation_run" DROP COLUMN "series_id"`)
    await queryRunner.query(`ALTER TABLE "evaluation_extraction_run" DROP COLUMN "series_position"`)
    await queryRunner.query(`ALTER TABLE "evaluation_extraction_run" DROP COLUMN "series_id"`)
    await queryRunner.query(`DROP INDEX "public"."IDX_98c42c49cc1ab62a30f4beaa98"`)
    await queryRunner.query(`DROP INDEX "public"."IDX_4d4b30ed7bf8dfb940c1b8222d"`)
    await queryRunner.query(`DROP TABLE "evaluation_conversation_run_series"`)
    await queryRunner.query(`DROP INDEX "public"."IDX_144487a33c26b22fd07fea063f"`)
    await queryRunner.query(`DROP TABLE "evaluation_extraction_run_series"`)
  }
}
