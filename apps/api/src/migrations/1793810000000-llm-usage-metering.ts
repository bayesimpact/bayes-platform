import type { MigrationInterface, QueryRunner } from "typeorm"

/**
 * LLM token metering (ADR 0033): the durable ledger `llm_usage` (one row per LLM
 * call), the live pricing table `llm_model_price` (one row per model, token
 * kind and price period, the current price being the row with a null
 * `valid_to`), and the read-only `analytics.llm_usage` view, which joins each
 * call to the price in effect when the call was made and computes the cost at
 * read time. A price change closes the current row and opens a new one; the
 * history is never re-priced. A partial unique index allows one current price
 * per model and token kind, and the view takes one price at most per call and
 * token kind. `input_tokens` holds the whole input, cache included, and
 * `output_tokens` the whole output, reasoning included, so the cost prices the
 * input that is not cached, the cache reads, the cache writes and the output,
 * each once. The ledger has a retention of its own,
 * independent of the conversation; the API never reads it back.
 *
 * The view drops the row id and `agent_message_id` (a view never exposes an id
 * or a message id) and joins the organization and project names, like the other
 * analytics views.
 */
export class LlmUsageMetering1793810000000 implements MigrationInterface {
  name = "LlmUsageMetering1793810000000"

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "llm_usage" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP,
        "organization_id" uuid NOT NULL,
        "project_id" uuid NOT NULL,
        "agent_id" uuid NOT NULL,
        "agent_message_id" uuid,
        "model" character varying NOT NULL,
        "provider" character varying NOT NULL,
        "call_kind" character varying NOT NULL,
        "input_tokens" integer NOT NULL DEFAULT 0,
        "output_tokens" integer NOT NULL DEFAULT 0,
        "cache_read_tokens" integer NOT NULL DEFAULT 0,
        "cache_write_tokens" integer NOT NULL DEFAULT 0,
        "reasoning_tokens" integer NOT NULL DEFAULT 0,
        CONSTRAINT "PK_llm_usage" PRIMARY KEY ("id")
      )`,
    )
    await queryRunner.query(
      `CREATE INDEX "ix_llm_usage_agent_message" ON "llm_usage" ("agent_message_id")`,
    )
    await queryRunner.query(
      `CREATE INDEX "ix_llm_usage_project_created" ON "llm_usage" ("project_id", "created_at")`,
    )
    await queryRunner.query(
      `CREATE INDEX "ix_llm_usage_org_created" ON "llm_usage" ("organization_id", "created_at")`,
    )
    await queryRunner.query(
      `CREATE TABLE "llm_model_price" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP,
        "model" character varying NOT NULL,
        "token_kind" character varying NOT NULL,
        "price_per_million" numeric(12,6) NOT NULL,
        "currency" character varying NOT NULL DEFAULT 'USD',
        "valid_from" TIMESTAMP NOT NULL,
        "valid_to" TIMESTAMP,
        CONSTRAINT "uq_llm_model_price_model_kind_from" UNIQUE ("model", "token_kind", "valid_from"),
        CONSTRAINT "PK_llm_model_price" PRIMARY KEY ("id")
      )`,
    )
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_llm_model_price_current" ON "llm_model_price" ("model", "token_kind") WHERE "valid_to" IS NULL AND "deleted_at" IS NULL`,
    )
    await queryRunner.query(`CREATE VIEW "analytics"."llm_usage" AS
    SELECT u.organization_id,
           u.project_id,
           u.agent_id,
           p.name AS project_name,
           o.name AS organization_name,
           u.model,
           u.provider,
           u.call_kind,
           u.input_tokens,
           u.output_tokens,
           u.cache_read_tokens,
           u.cache_write_tokens,
           u.reasoning_tokens,
           u.created_at,
           -- input_tokens is the whole input, cache included, and output_tokens
           -- is the whole output, reasoning included: each token is priced once.
           -- A cached token without a cache price takes the input price.
           (
             (COALESCE(p_in.price_per_million, 0)
               * GREATEST(u.input_tokens - u.cache_read_tokens - u.cache_write_tokens, 0))
             + (COALESCE(p_cr.price_per_million, p_in.price_per_million, 0) * u.cache_read_tokens)
             + (COALESCE(p_cw.price_per_million, p_in.price_per_million, 0) * u.cache_write_tokens)
             + (COALESCE(p_out.price_per_million, 0) * u.output_tokens)
           ) / 1000000 AS cost
    FROM llm_usage u
    LEFT JOIN project p ON p.id = u.project_id AND p.deleted_at IS NULL
    LEFT JOIN organization o ON o.id = u.organization_id
    -- The price in effect when the call was made: the period that contains
    -- u.created_at ([valid_from, valid_to[, the current price being open-ended).
    -- One price at most per token kind, the latest one, so that two periods
    -- that overlap never duplicate a call.
    LEFT JOIN LATERAL (
      SELECT mp.price_per_million
      FROM llm_model_price mp
      WHERE mp.model = u.model
        AND mp.token_kind = 'input'
        AND mp.valid_from <= u.created_at
        AND (mp.valid_to IS NULL OR mp.valid_to > u.created_at)
        AND mp.deleted_at IS NULL
      ORDER BY mp.valid_from DESC
      LIMIT 1
    ) p_in ON true
    LEFT JOIN LATERAL (
      SELECT mp.price_per_million
      FROM llm_model_price mp
      WHERE mp.model = u.model
        AND mp.token_kind = 'output'
        AND mp.valid_from <= u.created_at
        AND (mp.valid_to IS NULL OR mp.valid_to > u.created_at)
        AND mp.deleted_at IS NULL
      ORDER BY mp.valid_from DESC
      LIMIT 1
    ) p_out ON true
    LEFT JOIN LATERAL (
      SELECT mp.price_per_million
      FROM llm_model_price mp
      WHERE mp.model = u.model
        AND mp.token_kind = 'cache_read'
        AND mp.valid_from <= u.created_at
        AND (mp.valid_to IS NULL OR mp.valid_to > u.created_at)
        AND mp.deleted_at IS NULL
      ORDER BY mp.valid_from DESC
      LIMIT 1
    ) p_cr ON true
    LEFT JOIN LATERAL (
      SELECT mp.price_per_million
      FROM llm_model_price mp
      WHERE mp.model = u.model
        AND mp.token_kind = 'cache_write'
        AND mp.valid_from <= u.created_at
        AND (mp.valid_to IS NULL OR mp.valid_to > u.created_at)
        AND mp.deleted_at IS NULL
      ORDER BY mp.valid_from DESC
      LIMIT 1
    ) p_cw ON true
    WHERE u.deleted_at IS NULL
  `)
    // The role was created by the analytics-schema migration; grant it the new
    // view (default privileges apply to tables, not views, so it is explicit).
    await queryRunner.query(`GRANT SELECT ON "analytics"."llm_usage" TO analytics_reader`)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`REVOKE SELECT ON "analytics"."llm_usage" FROM analytics_reader`)
    await queryRunner.query(`DROP VIEW "analytics"."llm_usage"`)
    await queryRunner.query(`DROP TABLE "llm_model_price"`)
    await queryRunner.query(`DROP TABLE "llm_usage"`)
  }
}
