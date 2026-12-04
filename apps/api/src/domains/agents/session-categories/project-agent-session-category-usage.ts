import type { EntityManager } from "typeorm"

/**
 * Among the given project categories, the ones a conversation or a public chat session carries:
 * directly, or through the category of an agent. A change to such a category applies to the next
 * classifications only.
 */
export async function findProjectAgentSessionCategoryIdsInUse(
  manager: EntityManager,
  categoryIds: string[],
): Promise<Set<string>> {
  if (categoryIds.length === 0) return new Set()
  const rows: { categoryId: string }[] = await manager.query(
    `SELECT DISTINCT COALESCE(
        session_category.project_agent_session_category_id,
        agent_category.project_agent_session_category_id
      ) AS "categoryId"
      FROM conversation_agent_session_category session_category
      JOIN agent_session_category agent_category
        ON agent_category.id = session_category.agent_session_category_id
      WHERE COALESCE(
        session_category.project_agent_session_category_id,
        agent_category.project_agent_session_category_id
      ) = ANY($1::uuid[])
      UNION
      SELECT agent_category.project_agent_session_category_id AS "categoryId"
      FROM public_agent_session_category session_category
      JOIN agent_session_category agent_category
        ON agent_category.id = session_category.agent_session_category_id
      WHERE agent_category.project_agent_session_category_id = ANY($1::uuid[])`,
    [categoryIds],
  )
  return new Set(rows.map((row) => row.categoryId))
}
