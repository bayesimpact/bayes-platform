import type { MigrationInterface, QueryRunner } from "typeorm"

export class ProjectModelVertexLocations1796660875175 implements MigrationInterface {
  name = "ProjectModelVertexLocations1796660875175"

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "project_model" ADD "locations" text array`)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "project_model" DROP COLUMN "locations"`)
  }
}
