import type { Tool } from "@modelcontextprotocol/client"

/**
 * Only a deployment can allow automatic calls on a restricted server. An MCP
 * annotation can remove permission, never override that list. Unlisted legacy
 * servers keep their unannotated tools until the operator sets the "*" fallback.
 */
export function automaticTools(
  tools: Tool[],
  serverId: string | undefined,
  policy = process.env.MCP_AUTOMATIC_TOOLS,
): Tool[] {
  let allowed: string[] | undefined
  if (policy !== undefined) {
    let rules: unknown
    try {
      rules = JSON.parse(policy)
    } catch {
      throw Error("Invalid MCP tool policy")
    }
    if (!rules || typeof rules !== "object" || Array.isArray(rules))
      throw Error("Invalid MCP tool policy")
    const entries = new Map(Object.entries(rules))
    for (const names of entries.values()) {
      if (!Array.isArray(names) || !names.every((name) => typeof name === "string")) {
        throw Error("Invalid MCP tool policy")
      }
    }
    allowed = (serverId ? entries.get(serverId) : undefined) ?? entries.get("*")
  }
  const denied = new Set(
    tools
      .filter(
        (tool) =>
          tool.annotations?.readOnlyHint === false ||
          tool.annotations?.destructiveHint === true ||
          tool._meta?.["bayes.org/requiresConfirmation"] === true,
      )
      .map((tool) => tool.name),
  )
  // Calls go by name. A duplicate listing must not reintroduce a guarded tool.
  return tools.filter((tool) => !denied.has(tool.name) && (!allowed || allowed.includes(tool.name)))
}
