import type { MigrationInterface, QueryRunner } from "typeorm"

/**
 * Adds `agent_name` to the `analytics.llm_usage` view, so that the cost
 * dashboard filters and ranks the agents by name. The name stays readable once
 * the agent is deleted: its calls were made and paid. The column comes last,
 * since `CREATE OR REPLACE VIEW` only adds columns at the end; `down` drops the
 * view and creates it again without the column.
 *
 * Written by hand: TypeORM does not track this view, so `migration:generate`
 * has nothing to diff.
 */
function llmUsageViewQuery(withAgentName: boolean): string {
  const agentNameColumn = withAgentName ? ",\n           a.name AS agent_name" : ""
  const agentJoin = withAgentName ? "\n    LEFT JOIN agent a ON a.id = u.agent_id" : ""
  return `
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
           ) / 1000000 AS cost${agentNameColumn}
    FROM llm_usage u
    LEFT JOIN project p ON p.id = u.project_id AND p.deleted_at IS NULL
    LEFT JOIN organization o ON o.id = u.organization_id${agentJoin}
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
`
}

export class LlmUsageAgentName1797353083529 implements MigrationInterface {
  name = "LlmUsageAgentName1797353083529"

  public async up(queryRunner: QueryRunner): Promise<void> {
    // CREATE OR REPLACE keeps the grant of analytics_reader on the view.
    await queryRunner.query(
      `CREATE OR REPLACE VIEW "analytics"."llm_usage" AS ${llmUsageViewQuery(true)}`,
    )
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP VIEW "analytics"."llm_usage"`)
    await queryRunner.query(`CREATE VIEW "analytics"."llm_usage" AS ${llmUsageViewQuery(false)}`)
    await queryRunner.query(`GRANT SELECT ON "analytics"."llm_usage" TO analytics_reader`)
  }
}
