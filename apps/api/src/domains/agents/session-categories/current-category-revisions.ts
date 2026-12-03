import type { EntityManager } from "typeorm"

/**
 * For each given category of an agent, the id of the current revision of its project category.
 * A classification stores it on the session, to keep the name and description it was made with.
 * A category of an agent with no project category, or whose project category has no revision
 * record, is absent from the result.
 */
export async function findCurrentCategoryRevisionIds(
  manager: EntityManager,
  agentSessionCategoryIds: string[],
): Promise<Map<string, string>> {
  if (agentSessionCategoryIds.length === 0) return new Map()
  const rows: { agentSessionCategoryId: string; revisionId: string }[] = await manager.query(
    `SELECT agent_category.id AS "agentSessionCategoryId", category_revision.id AS "revisionId"
     FROM agent_session_category agent_category
     JOIN project_agent_session_category project_category
       ON project_category.id = agent_category.project_agent_session_category_id
     JOIN project_agent_session_category_revision category_revision
       ON category_revision.project_agent_session_category_id = project_category.id
      AND category_revision.revision = project_category.revision
     WHERE agent_category.id = ANY($1::uuid[])`,
    [agentSessionCategoryIds],
  )
  return new Map(rows.map((row) => [row.agentSessionCategoryId, row.revisionId]))
}
